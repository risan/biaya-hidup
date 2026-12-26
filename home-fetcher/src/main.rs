//! Downloads the Excel files with the minimum wages from the Ministry of Manpower, whose site does not answer GitHub.
//! It only saves them: `scrapers/kemnaker.js` reads and checks the numbers on GitHub.
use std::error::Error;
use std::path::Path;
use std::time::Duration;
use std::{env, fs, process, thread};

use serde::{Deserialize, Serialize};
use ureq::Agent;

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const LIST: &str = "https://satudata.kemnaker.go.id/api/v1/data/list_data?page=1&limit=100&search=UMP";
const ATTEMPTS: u64 = 4;
const LARGEST_FILE: u64 = 2_000_000;
// The default of 128 kB for each is for large downloads.
const BUFFER: usize = 16 * 1024;

#[derive(Deserialize)]
struct Answer {
    data: List,
}

#[derive(Deserialize)]
struct List {
    total: usize,
    data: Vec<Entry>,
}

// The ministry also sends the number of downloads, which changes every day.
#[derive(Deserialize, Serialize)]
struct Entry {
    id: u64,
    judul: String,
    file: String,
}

fn download(agent: &Agent, url: &str) -> Result<Vec<u8>> {
    let mut attempt = 1;

    loop {
        let body = agent
            .get(url)
            .call()
            .and_then(|mut response| response.body_mut().with_config().limit(LARGEST_FILE).read_to_vec());

        match body {
            Ok(body) => return Ok(body),
            Err(error) if attempt == ATTEMPTS => return Err(format!("{url}: {error}").into()),
            Err(_) => thread::sleep(Duration::from_secs(5 * attempt)),
        }

        attempt += 1;
    }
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

fn read_list(answer: &[u8]) -> Result<Vec<Entry>> {
    let Answer { data: list } = serde_json::from_slice(answer)?;

    if list.data.is_empty() || list.total > list.data.len() {
        return Err(format!("The list has {} files, and {} arrived", list.total, list.data.len()).into());
    }

    if let Some(entry) = list.data.iter().find(|entry| !is_of_the_ministry(&entry.file)) {
        return Err(format!("{} is not at the ministry", entry.file).into());
    }

    Ok(list.data)
}

// Post-quantum encryption, which ring does not have, needs a larger library, and these files are public.
#[expect(deprecated)]
fn run(directory: &Path) -> Result<()> {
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
    let entries = read_list(&download(&agent, LIST)?)?;
    let list = serde_json::to_string_pretty(&entries)? + "\n";
    let saved = directory.join("list.json");

    // A new upload gets a new address, so the same list means the same files.
    if fs::read_to_string(&saved).is_ok_and(|saved| saved == list) {
        println!("Nothing new in {} files", entries.len());

        return Ok(());
    }

    for entry in &entries {
        fs::write(
            directory.join(format!("{}.xlsx", entry.id)),
            download(&agent, &entry.file)?,
        )?;
    }

    // Last, so that the next run tries again when a download fails.
    fs::write(saved, list)?;
    println!("Saved {} files", entries.len());

    Ok(())
}

fn main() {
    let Some(directory) = env::args_os().nth(1) else {
        eprintln!("usage: biaya-hidup-fetch <directory>");
        process::exit(2);
    };

    if let Err(error) = run(Path::new(&directory)) {
        eprintln!("{error}");
        process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(total: usize, file: &str) -> Vec<u8> {
        format!(
            r#"{{"data":{{"total":{total},"data":[{{"id":7,"judul":"UMP","file":"{file}","total_download":3}}]}}}}"#
        )
        .into_bytes()
    }

    #[test]
    fn keeps_only_what_does_not_change_every_day() {
        let entries = read_list(&answer(1, "https://satudata-dev.kemnaker.go.id/a.xlsx")).unwrap();

        assert_eq!(
            serde_json::to_string(&entries).unwrap(),
            r#"[{"id":7,"judul":"UMP","file":"https://satudata-dev.kemnaker.go.id/a.xlsx"}]"#
        );
    }

    #[test]
    fn refuses_a_part_of_the_list_and_an_address_elsewhere() {
        assert!(read_list(&answer(2, "https://satudata.kemnaker.go.id/a.xlsx")).is_err());
        assert!(read_list(br#"{"data":{"total":0,"data":[]}}"#).is_err());

        for file in [
            "http://satudata.kemnaker.go.id/a.xlsx",
            "https://192.168.1.1/a.kemnaker.go.id/",
            "https://kemnaker.go.id.example.com/a.xlsx",
            "https://example.com?.kemnaker.go.id/a.xlsx",
            "https://a@192.168.1.1:80#.kemnaker.go.id/a.xlsx",
        ] {
            assert!(read_list(&answer(1, file)).is_err(), "{file}");
        }
    }
}
