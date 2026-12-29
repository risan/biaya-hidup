//! Downloads the Excel files with the minimum wages from the Ministry of Manpower, the prices of fuel and LPG of
//! Pertamina, and the food prices of Bank Indonesia. Their sites do not answer GitHub. It only saves the files:
//! `scrapers/kemnaker.js`, `scrapers/pertamina.js`, `scrapers/lpg.js` and `scrapers/pihps.js` read and check the numbers
//! on GitHub.
use std::collections::HashMap;
use std::error::Error;
use std::io::ErrorKind;
use std::path::Path;
use std::time::Duration;
use std::{env, fs, process, thread};

use serde::de::{DeserializeOwned, IgnoredAny};
use serde::{Deserialize, Serialize};
use ureq::Agent;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const LIST: &str = "https://satudata.kemnaker.go.id/api/v1/data/list_data?page=1&limit=100&search=UMP";
/// The page https://mypertamina.id/about/product-price shows this.
const PRICES: &str = "https://api.web.mypertamina.id/price";
/// The page https://pertaminapatraniaga.com/page/harga-terbaru-lpg shows this.
const LPG: &str = "https://pertaminapatraniaga.com/api/api/v1/post/get-by-slug/page/harga-terbaru-lpg";
/// The page https://www.bi.go.id/hargapangan/TabelHarga/PasarTradisionalDaerah shows this.
const FOOD: &str = "https://www.bi.go.id/hargapangan/WebSite/TabelHarga/GetGridDataKomoditas?price_type_id=1&province_id=&regency_id=&showKota=true&showPasar=false&tipe_laporan=1";
/// The foods of the survey are com_1 to com_21. `scrapers/pihps.js` fails when one of data/foods.csv has no file.
const FOODS: u8 = 21;
const USAGE: &str =
    "usage: biaya-hidup-fetch wages <directory> | fuel <file> | lpg <file> | food <directory> <from> <to>";
const ATTEMPTS: u64 = 4;
const LARGEST_FILE: u64 = 2_000_000;
// The default of 128 kB for each is for large downloads.
const BUFFER: usize = 16 * 1024;

#[derive(Deserialize)]
struct Answer<T> {
    data: List<T>,
}

#[derive(Deserialize)]
struct List<T> {
    total: usize,
    data: Vec<T>,
}

#[derive(Deserialize)]
struct Page {
    data: Content,
}

#[derive(Deserialize)]
struct Content {
    content: HashMap<String, IgnoredAny>,
}

#[derive(Deserialize)]
struct Listed {
    id: u64,
    judul: String,
    file: Option<String>,
}

#[derive(Deserialize)]
struct Table {
    data: Vec<IgnoredAny>,
}

// Without the number of downloads, which changes every day.
#[derive(Deserialize, PartialEq, Serialize)]
struct Entry {
    id: u64,
    judul: String,
    file: String,
}

fn get(agent: &Agent, url: &str) -> Result<Vec<u8>> {
    let mut response = agent.get(url).call()?;

    // Without this, a redirect counts as a file.
    if response.status() != 200 {
        return Err(format!("HTTP {}", response.status()).into());
    }

    Ok(response.body_mut().with_config().limit(LARGEST_FILE).read_to_vec()?)
}

fn download(agent: &Agent, url: &str) -> Result<Vec<u8>> {
    let mut attempt = 1;

    loop {
        match get(agent, url) {
            Ok(body) => return Ok(body),
            Err(error) if attempt == ATTEMPTS => return Err(format!("{url}: {error}").into()),
            Err(_) => thread::sleep(Duration::from_secs(5 * attempt)),
        }

        attempt += 1;
    }
}

/// An Excel file is a zip file, whose last part has this mark. A page with a message or a file that was cut off has not.
fn is_complete_excel(bytes: &[u8]) -> bool {
    bytes.starts_with(b"PK\x03\x04") && bytes.windows(4).any(|mark| mark == b"PK\x05\x06")
}

fn is_about_wages(title: &str) -> bool {
    let title = title.trim();
    let title = title.strip_prefix("Nilai ").unwrap_or(title);

    title.starts_with("UMP") || title.starts_with("Upah Minimum Provinsi")
}

/// This runs in a home network and its files become public, so it must not open any other address.
fn is_of_the_ministry(url: &str) -> bool {
    url.strip_prefix("https://")
        .and_then(|rest| rest.split_once('/'))
        .is_some_and(|(host, _)| {
            let plain = host
                .chars()
                .all(|letter| letter.is_ascii_alphanumeric() || letter == '-' || letter == '.');

            plain && host.ends_with(".kemnaker.go.id")
        })
}

fn read_answer<T: DeserializeOwned>(answer: &[u8]) -> Result<Vec<T>> {
    let Answer { data: list } = serde_json::from_slice(answer)?;

    if list.total > list.data.len() {
        return Err(format!("The list has {} rows, and {} arrived", list.total, list.data.len()).into());
    }

    Ok(list.data)
}

fn read_list(answer: &[u8]) -> Result<Vec<Entry>> {
    let entries = read_answer::<Listed>(answer)?
        .into_iter()
        .filter(|listed| is_about_wages(&listed.judul))
        .map(|Listed { id, judul, file }| match file {
            Some(file) if is_of_the_ministry(&file) => Ok(Entry { id, judul, file }),
            _ => Err(format!("{judul}: no file at the ministry").into()),
        })
        .collect::<Result<Vec<Entry>>>()?;

    if entries.is_empty() {
        return Err("The list has no wages".into());
    }

    Ok(entries)
}

/// Saves all new files, or none when one of them is not good. Returns how many.
fn save(directory: &Path, entries: &[Entry], download: impl Fn(&str) -> Result<Vec<u8>>) -> Result<usize> {
    let list = directory.join("list.json");
    let saved: Vec<Entry> = match fs::read(&list) {
        Ok(saved) => serde_json::from_slice(&saved)?,
        Err(error) if error.kind() == ErrorKind::NotFound => Vec::new(),
        Err(error) => return Err(error.into()),
    };

    if saved == entries {
        return Ok(0);
    }

    let mut files = Vec::new();

    // A new upload gets a new address, so the same entry means the same file.
    for entry in entries.iter().filter(|entry| !saved.contains(entry)) {
        let bytes = download(&entry.file)?;

        if !is_complete_excel(&bytes) {
            return Err(format!("{}: not a complete Excel file", entry.file).into());
        }

        files.push((directory.join(format!("{}.xlsx", entry.id)), bytes));
    }

    for (path, bytes) in &files {
        fs::write(path, bytes)?;
    }

    // Last, so that the next run tries again when this one stops halfway.
    fs::write(list, serde_json::to_string_pretty(entries)? + "\n")?;

    Ok(files.len())
}

fn has_fuel(answer: &[u8]) -> Result<bool> {
    Ok(!read_answer::<IgnoredAny>(answer)?.is_empty())
}

fn has_page(answer: &[u8]) -> Result<bool> {
    let Page { data } = serde_json::from_slice(answer)?;

    Ok(!data.content.is_empty())
}

/// Saves the answer of Pertamina as it is. Returns whether it is another one than before.
fn save_prices(file: &Path, answer: &[u8], has_prices: impl Fn(&[u8]) -> Result<bool>) -> Result<bool> {
    if !has_prices(answer)? {
        return Err("The answer has no prices".into());
    }

    if fs::read(file).is_ok_and(|saved| saved == answer) {
        return Ok(false);
    }

    fs::write(file, answer)?;

    Ok(true)
}

fn is_day(text: &str) -> bool {
    text.len() == 10 && text.chars().all(|letter| letter.is_ascii_digit() || letter == '-')
}

/// Saves the table of every food, or none when one of them is not good: foods of other days would look like a change.
fn save_food(directory: &Path, from: &str, to: &str, download: impl Fn(&str) -> Result<Vec<u8>>) -> Result<()> {
    if !is_day(from) || !is_day(to) {
        return Err(USAGE.into());
    }

    let mut files = Vec::new();

    for food in 1..=FOODS {
        let url = format!("{FOOD}&comcat_id=com_{food}&start_date={from}&end_date={to}");
        let answer = download(&url)?;
        // Bank Indonesia answers a visitor that it refuses with a web page.
        let table: Table = serde_json::from_slice(&answer).map_err(|error| format!("com_{food}: {error}"))?;

        if table.data.is_empty() {
            return Err(format!("com_{food}: no prices").into());
        }

        files.push((directory.join(format!("com_{food}.json")), answer));
    }

    for (path, answer) in &files {
        fs::write(path, answer)?;
    }

    Ok(())
}

// Post-quantum encryption, which ring does not have, needs a larger library, and these files are public.
#[expect(deprecated)]
fn run(source: &str, path: &Path, days: &[String]) -> Result<()> {
    rustls::crypto::ring::default_provider()
        .install_default()
        .map_err(|_| "No encryption")?;

    let agent: Agent = Agent::config_builder()
        .https_only(true)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(60)))
        .user_agent("Mozilla/5.0 (compatible; data-check)")
        .input_buffer_size(BUFFER)
        .output_buffer_size(BUFFER)
        .build()
        .into();

    match (source, days) {
        ("wages", []) => {
            let entries = read_list(&download(&agent, LIST)?)?;
            let count = save(path, &entries, |url| download(&agent, url))?;

            println!("{} wage files, {count} new", entries.len());
        }
        ("fuel", []) => {
            let is_new = save_prices(path, &download(&agent, PRICES)?, has_fuel)?;

            println!("{} fuel prices", if is_new { "New" } else { "The same" });
        }
        ("lpg", []) => {
            let is_new = save_prices(path, &download(&agent, LPG)?, has_page)?;

            println!("{} LPG prices", if is_new { "New" } else { "The same" });
        }
        ("food", [from, to]) => {
            save_food(path, from, to, |url| {
                thread::sleep(Duration::from_secs(1));

                download(&agent, url)
            })?;

            println!("Food prices from {from} to {to}");
        }
        _ => return Err(USAGE.into()),
    }

    Ok(())
}

fn main() {
    let arguments: Vec<String> = env::args().skip(1).collect();
    let [source, path, days @ ..] = arguments.as_slice() else {
        eprintln!("{USAGE}");
        process::exit(2);
    };

    if let Err(error) = run(source, Path::new(path), days) {
        eprintln!("{error}");
        process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::path::PathBuf;

    use super::*;

    const GOOD: &[u8] = b"PK\x03\x04 wages PK\x05\x06 end";

    fn answer(total: usize, title: &str, file: &str) -> Vec<u8> {
        format!(
            r#"{{"data":{{"total":{total},"data":[{{"id":7,"judul":"{title}","file":{file},"total_download":3}}]}}}}"#
        )
        .into_bytes()
    }

    fn entry(id: u64, file: &str) -> Entry {
        Entry {
            id,
            judul: "UMP".to_owned(),
            file: file.to_owned(),
        }
    }

    fn empty_directory(name: &str) -> PathBuf {
        let directory = env::temp_dir().join(format!("biaya-hidup-fetch-{}-{name}", process::id()));

        fs::create_dir_all(&directory).unwrap();

        directory
    }

    #[test]
    fn keeps_only_what_does_not_change_every_day() {
        let file = r#""https://satudata-dev.kemnaker.go.id/a.xlsx""#;
        let entries = read_list(&answer(1, " Nilai Upah Minimum Provinsi (UMP)", file)).unwrap();

        assert_eq!(
            serde_json::to_string(&entries).unwrap(),
            r#"[{"id":7,"judul":" Nilai Upah Minimum Provinsi (UMP)","file":"https://satudata-dev.kemnaker.go.id/a.xlsx"}]"#
        );
    }

    #[test]
    fn another_document_does_not_stop_the_wages() {
        let list = br#"{"data":{"total":3,"data":[
            {"id":1,"judul":"Kepatuhan UMP","file":null},
            {"id":2,"judul":"Peta UMP","file":"https://example.com/a.pdf"},
            {"id":3,"judul":"UMP Tahun 2026","file":"https://satudata.kemnaker.go.id/a.xlsx"}
        ]}}"#;

        assert_eq!(
            read_list(list)
                .unwrap()
                .iter()
                .map(|entry| entry.id)
                .collect::<Vec<_>>(),
            [3]
        );
    }

    #[test]
    fn refuses_a_part_of_the_list_and_an_address_elsewhere() {
        assert!(read_list(&answer(2, "UMP", r#""https://satudata.kemnaker.go.id/a.xlsx""#)).is_err());
        assert!(read_list(br#"{"data":{"total":0,"data":[]}}"#).is_err());

        for file in [
            "null",
            r#""http://satudata.kemnaker.go.id/a.xlsx""#,
            r#""https://192.168.1.1/a.kemnaker.go.id/""#,
            r#""https://kemnaker.go.id.example.com/a.xlsx""#,
            r#""https://example.com?.kemnaker.go.id/a.xlsx""#,
            r#""https://a@192.168.1.1:80#.kemnaker.go.id/a.xlsx""#,
        ] {
            assert!(read_list(&answer(1, "UMP", file)).is_err(), "{file}");
        }
    }

    #[test]
    fn saves_the_prices_only_when_they_are_whole_and_new() {
        let directory = empty_directory("fuel");
        let file = directory.join("prices.json");
        let old = br#"{"data":{"total":1,"data":[{"province":"Prov. Aceh"}]}}"#;

        assert!(save_prices(&file, old, has_fuel).unwrap());
        assert!(!save_prices(&file, old, has_fuel).unwrap());

        for bad in [
            &b"<html>"[..],
            br#"{"data":{"total":0,"data":[]}}"#,
            br#"{"data":{"total":2,"data":[{"province":"Prov. Aceh"}]}}"#,
        ] {
            assert!(save_prices(&file, bad, has_fuel).is_err());
            assert_eq!(fs::read(&file).unwrap(), old);
        }

        fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn saves_the_food_prices_only_when_every_food_has_some() {
        let directory = empty_directory("food");
        let good = br#"{"data":[{"name":"Semua Provinsi","29/12/2026":"44,000"}]}"#;
        let save = |bad: &'static [u8]| {
            save_food(&directory, "2026-12-15", "2026-12-29", |url| {
                Ok(if url.contains("com_21&") { bad } else { good }.to_vec())
            })
        };

        for bad in [&b"<!-- saved from url -->"[..], br#"{"data":[]}"#] {
            assert!(save(bad).is_err());
            assert_eq!(fs::read_dir(&directory).unwrap().count(), 0);
        }

        save(good).unwrap();
        assert_eq!(fs::read_dir(&directory).unwrap().count(), usize::from(FOODS));
        assert!(save_food(&directory, "yesterday", "2026-12-29", |_| Ok(good.to_vec())).is_err());
        fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn a_page_without_content_has_no_prices() {
        assert!(has_page(br#"{"data":{"title":"LPG","content":{"a":{"props":{}}}}}"#).unwrap());
        assert!(!has_page(br#"{"data":{"content":{}}}"#).unwrap());
        // The answer for a page that is gone.
        assert!(has_page(br#"{"succeeded":false,"data":null}"#).is_err());
    }

    #[test]
    fn a_redirect_is_not_a_file() {
        let server = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/a.xlsx", server.local_addr().unwrap());
        let answering = thread::spawn(move || {
            let (mut stream, _) = server.accept().unwrap();

            let _ = stream.read(&mut [0; 1024]).unwrap();
            stream
                .write_all(b"HTTP/1.1 302 Found\r\nLocation: /login\r\nContent-Length: 0\r\n\r\n")
                .unwrap();
        });
        let agent: Agent = Agent::config_builder().max_redirects(0).build().into();

        assert!(get(&agent, &url).unwrap_err().to_string().contains("302"));
        answering.join().unwrap();
    }

    #[test]
    fn a_bad_file_changes_nothing_and_the_next_run_tries_again() {
        let directory = empty_directory("bad");
        let files = || {
            let mut names: Vec<_> = fs::read_dir(&directory)
                .unwrap()
                .map(|file| file.unwrap().file_name())
                .collect();

            names.sort();
            names
        };

        assert_eq!(save(&directory, &[entry(1, "old")], |_| Ok(GOOD.to_vec())).unwrap(), 1);
        assert_eq!(save(&directory, &[entry(1, "old")], |_| unreachable!()).unwrap(), 0);

        let newer = [entry(3, "new"), entry(2, "bad"), entry(1, "old")];

        for bad in [&b"<html>"[..], b"", &GOOD[..12]] {
            let download = |url: &str| Ok(if url == "bad" { bad } else { GOOD }.to_vec());

            assert!(save(&directory, &newer, download).is_err());
            assert_eq!(files(), ["1.xlsx", "list.json"]);
        }

        // Without the one that is there already.
        let download = |url: &str| {
            if url == "old" {
                Err("gone".into())
            } else {
                Ok(GOOD.to_vec())
            }
        };

        assert_eq!(save(&directory, &newer, download).unwrap(), 2);
        assert_eq!(files(), ["1.xlsx", "2.xlsx", "3.xlsx", "list.json"]);
        fs::remove_dir_all(&directory).unwrap();
    }
}
