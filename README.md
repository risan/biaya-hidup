# Biaya Hidup

The cost of living in Indonesia, by city: [biayahidup.datatins.com](https://biayahidup.datatins.com). It has inflation by
month, minimum wages by year, what people earn and spend, fuel and electricity prices, and food prices by day.

Inflation comes from Statistics Indonesia (BPS), for 150 cities and regencies and all 38 provinces: by month since 1979,
in a year for each December since 1979 and each month since 2024, and in a year for 11 groups of goods and services
since 2024.

The minimum wage of each province (UMP) comes from the Ministry of Manpower, by year since 2016. Cities and regencies
can have one of their own (UMK), never lower, which comes from the decisions of the governors, a regulation of the
ministry, or news while we cannot find the decision. We have 37 provinces so far, 29 of them for 2027, and some only in part.
In Jakarta and some others, no place has one.

The cost of a decent life (KHL) of each province comes from the Ministry of Manpower. We have 2025, the basis of the
minimum wages of 2026. Next to it is [our own estimate](#our-living-wage) of what a family needs, in every city and regency.

The average wage and the spending per person come from BPS, for each province: wages for 2016 and since 2024, and spending
since 2011. The poverty line and the share of poor people are there for all 514 cities and regencies, since 2004 with some
gaps. The unemployment rate, since 2018, and the human development index (HDI), since 2020, are there for them too.

The rent of a house comes from BPS, for 150 cities and regencies: the average of each year since 2025, with a contract (kontrak) and
without an end date (sewa). School fees and the fares of city transport come from BPS too, and the prices of tap water from the
Ministry of Public Works.

[Two cities](https://biayahidup.datatins.com/kota/bandingkan/) can be compared side by side: minimum wage, income, spending,
poverty, rent, food, fuel, school fees, transport, water and inflation. Unemployment and the HDI are not there.

The fuel prices are those of Pertamina, for seven fuels in each province and in the free trade zones of Batam and Sabang,
since March 2022 with some gaps. Those of Shell, BP and Vivo in and around Jakarta start in September 2026 or later.

The electricity prices are those of PLN for homes, since October 2026.

The food prices come from two official surveys, which are never mixed:

| | Bank Indonesia (PIHPS) | Ministry of Trade (SP2KP) |
|---|---|---|
| Places | 110 cities and regencies | all 514 cities and regencies |
| Foods | 21: rice, chicken, beef, eggs, shallots, garlic, chili, cooking oil, sugar | 16 of the same kinds, with Minyakita |
| Days | Weekdays since 2017, without some public holidays | Weekdays since February 2024, without most public holidays |
| Unit | 1 kg | 1 kg, and 1 litre for cooking oil |

This is an independent project. It is not a project of the government, BPS or Bank Indonesia.

## Get the Data

| What | Where |
|---|---|
| Everything | [`/download/pangan.zip`](https://biayahidup.datatins.com/download/pangan.zip) |
| One food, all cities, all days | `/csv/<food>.csv`, such as [`/csv/telur-ayam.csv`](https://biayahidup.datatins.com/csv/telur-ayam.csv) |
| One city, all foods, all days | `/api/cities/<city>.json`, such as [`/api/cities/bandung.json`](https://biayahidup.datatins.com/api/cities/bandung.json) |
| The newest prices and changes | [`/api/latest.json`](https://biayahidup.datatins.com/api/latest.json) |

These files have the survey of Bank Indonesia. The same files of the Ministry of Trade:
[`/download/pangan-kemendag.zip`](https://biayahidup.datatins.com/download/pangan-kemendag.zip), `/csv/kemendag/<food>.csv`,
`/api/kemendag/<city>.json` and [`/api/kemendag/latest.json`](https://biayahidup.datatins.com/api/kemendag/latest.json).

The columns of a CSV:

| Column | Meaning |
|---|---|
| `date` | The survey day |
| `average` | Our average of all cities, see below |
| `official` | The average that Bank Indonesia shows. The files of the Ministry of Trade do not have this column |
| `11.71`, `12.71`, … | The price in one city, exactly as the source has it. The name is the Kemendagri region code, as in [Wilayah ID](https://github.com/risan/wilayah-id). `cities.csv` has the names, and `regencies.csv` in the zip of the Ministry of Trade. |

An empty cell means that the city did not report.

Inflation is in percent, with one row for each month: 3.01 is 3.01%.

| What | Where |
|---|---|
| Everything | [`/download/inflasi.zip`](https://biayahidup.datatins.com/download/inflasi.zip) |
| All goods and services, all places | [`/csv/inflasi/bulanan.csv`](https://biayahidup.datatins.com/csv/inflasi/bulanan.csv) (in a month) and [`/csv/inflasi/tahunan.csv`](https://biayahidup.datatins.com/csv/inflasi/tahunan.csv) (in a year) |
| One group, all places, in a year | `/csv/inflasi/<group>.csv`, such as [`/csv/inflasi/transportasi.csv`](https://biayahidup.datatins.com/csv/inflasi/transportasi.csv) |
| One city, all months | `/api/inflasi/<city>.json`, such as [`/api/inflasi/bandung.json`](https://biayahidup.datatins.com/api/inflasi/bandung.json) |
| The newest month | [`/api/inflasi/latest.json`](https://biayahidup.datatins.com/api/inflasi/latest.json) |

Column `00` is Indonesia, and other columns with two digits are provinces. BPS has one number for all of Jakarta, in
column `31` and in `/api/inflasi/jakarta.json`. `places.csv` in the zip has the names. An empty cell means that BPS did not measure that place then.

The minimum wages are in rupiah per month, with one row for each year and one column for each province:
[`/csv/upah/provinsi.csv`](https://biayahidup.datatins.com/csv/upah/provinsi.csv), and with names in
[`/api/upah/provinsi.json`](https://biayahidup.datatins.com/api/upah/provinsi.json). The minimum wages of cities and
regencies have one row for each year and place, with the decision or the news that they come from:
[`/csv/upah/kota.csv`](https://biayahidup.datatins.com/csv/upah/kota.csv). A row without a wage: the place has none of its
own, and the wage of the province applies. A row without a number of a decision: the source is news. A place that no source
names has no row. The cost of a decent life is in [`/csv/upah/khl.csv`](https://biayahidup.datatins.com/csv/upah/khl.csv), with one column for each province. Our estimate of
what a family needs is in [`/csv/upah/layak.csv`](https://biayahidup.datatins.com/csv/upah/layak.csv), with one row for each
place, the prices of its 11 foods in rupiah per kg or litre, and in `own_prices` how many of them are of the place itself.

What people earn and spend, in rupiah per month, the percentage of poor people, the unemployment rate and the human
development index, with one column for each region (`00` is Indonesia):

| What | Where |
|---|---|
| The average net wage of employees, February and August | [`/csv/pendapatan/upah.csv`](https://biayahidup.datatins.com/csv/pendapatan/upah.csv) |
| Spending per person, and its part for food | [`pengeluaran.csv`](https://biayahidup.datatins.com/csv/pendapatan/pengeluaran.csv) and [`makanan.csv`](https://biayahidup.datatins.com/csv/pendapatan/makanan.csv) |
| The poverty line per person, and the percentage of poor people | [`garis-kemiskinan.csv`](https://biayahidup.datatins.com/csv/pendapatan/garis-kemiskinan.csv) and [`penduduk-miskin.csv`](https://biayahidup.datatins.com/csv/pendapatan/penduduk-miskin.csv) |
| The percentage of the labour force aged 15 or older that is unemployed, in August of each year | [`pengangguran.csv`](https://biayahidup.datatins.com/csv/pendapatan/pengangguran.csv) |
| The human development index, from 0 to 100 | [`ipm.csv`](https://biayahidup.datatins.com/csv/pendapatan/ipm.csv) |

The rent of a house is in [`/csv/sewa.csv`](https://biayahidup.datatins.com/csv/sewa.csv), in rupiah per month, the average of
a year. It has a row for each year and `kind` (`kontrak` or `sewa`), the `url` of the book, and one column for each place. Column `31` is all of Jakarta.
School fees per month ([`/csv/sekolah.csv`](https://biayahidup.datatins.com/csv/sekolah.csv), with `tk`, `sd`, `smp`, `sma` and
`kuliah`) and the fare of a ride ([`/csv/angkutan.csv`](https://biayahidup.datatins.com/csv/angkutan.csv)) have the same columns.

The average price of tap water, in rupiah per cubic metre, is in
[`/csv/air.csv`](https://biayahidup.datatins.com/csv/air.csv), with one row for each place.

[`bank-dunia.csv`](https://biayahidup.datatins.com/csv/pendapatan/bank-dunia.csv) has the percentage of people in Indonesia
below each poverty line of the World Bank. The columns are the lines of US$3.00, US$4.20 and US$8.30 per person per day, in
dollars of 2021 with the same buying power in each country.

`/api/wilayah/<code>.json` has a few main numbers of a region as ready texts, for the pages of
[Wilayah ID](https://wilayah.datatins.com).

The electricity prices are in rupiah per kWh:
[`/csv/listrik/rumah.csv`](https://biayahidup.datatins.com/csv/listrik/rumah.csv). The fuel prices of Shell, BP and Vivo are in
[`/csv/bbm/spbu.csv`](https://biayahidup.datatins.com/csv/bbm/spbu.csv). The LPG prices of Pertamina are in
[`/csv/bbm/lpg.csv`](https://biayahidup.datatins.com/csv/bbm/lpg.csv), with one row for each change and size of cylinder in
kilograms. An empty cell: Pertamina has no price there. The prices of Maluku, Papua and Kalimantan Utara are those of
Ambon, Jayapura and Tarakan.

The fuel prices of Pertamina are in rupiah per litre, with one file for each fuel, such as
[`/csv/bbm/pertamax.csv`](https://biayahidup.datatins.com/csv/bbm/pertamax.csv), and one row for each time that a price
changed. A row counts from `from` to `until`, which is empty for the newest prices. An empty cell: the fuel is not sold
there, or, before September 2026, the region was not on the list. When the next row starts later than the day after `until`, nobody saved the
prices between them. The newest prices are also in
[`/api/bbm/latest.json`](https://biayahidup.datatins.com/api/bbm/latest.json), where `seen` is the last day when we saw
them.

## Source

- [BPS](https://www.bps.go.id), Statistics Indonesia, for inflation, wages, spending, the poverty line,
  unemployment and the human development index. Its [terms](https://www.bps.go.id/id/term-of-use)
  allow reuse when you name BPS and link to the original table.
- The World Bank's [Poverty and Inequality Platform](https://pip.worldbank.org), for the share of people below its
  poverty lines.
- [Satudata Kemnaker](https://satudata.kemnaker.go.id), the data site of the Ministry of Manpower, for the minimum wages of
  provinces.
- The decisions of the governors, a regulation of the Ministry of Manpower, and news of governments and newspapers, for
  the minimum wages of cities and regencies. The [list](data/wages/decisions.json) has a link to each.
- [Asia Floor Wage Alliance](https://asia.floorwage.org/living-wage/), for the method of our living wage, and its own number
  for Indonesia.
- The [food composition data](https://www.panganku.org) of the Ministry of Health, for the energy of 11 foods.
- [Pertamina Patra Niaga](https://pertaminapatraniaga.com/page/harga-terbaru-lpg), its price list for LPG.
- [MyPertamina](https://mypertamina.id/about/product-price), the price list of Pertamina, for fuel. The older prices come
  from copies of that list at the [Internet Archive](https://web.archive.org).
- [Shell](https://www.shell.co.id/in_id/pengendara-bermotor/bahan-bakar-shell/harga-bahan-bakar-shell.html) for its own
  fuel prices, and [CNBC Indonesia](https://www.cnbcindonesia.com/tag/harga-bbm) and
  [detikcom](https://www.detik.com/tag/harga-bbm) for those of BP and Vivo.
- [PLN](https://www.pln.co.id/pelanggan-id/tarif-tenaga-listrik-id/penyesuaian-tarif-id) for electricity, and
  [regulation 7/2024](https://jdih.esdm.go.id/common/dokumen-external/Permen%20ESDM%20No%207%20Tahun%202024.pdf) of the
  Ministry of Energy for homes with a subsidy.
- [PIHPS](https://www.bi.go.id/hargapangan), the food price survey of Bank Indonesia.
- [SP2KP](https://sp2kp.kemendag.go.id), the price survey of the Ministry of Trade.

The rights to the prices stay with these institutions. Name them as the source when you use the prices.

The price data of the WFP and the World Bank for Indonesia uses the survey of Bank Indonesia,
so it is not a separate check.

## The Inflation of BPS

- `scrapers/bps.js` uses the [WebAPI of BPS](https://webapi.bps.go.id/developer/), which needs a free key in
  `BPS_API_KEY`. The terms ask for the sentence in the footer of the site, in these words. The key is a secret of the
  repository, and must never be in the code or a log.
- `data/inflation/places.csv` has the three numbers that BPS uses for each place in its tables, with their names. BPS
  has other region codes than Kemendagri, and calls some regencies by their capital: Purwokerto is Kab. Banyumas.
- `data/inflation/groups.csv` has the table of each group.
- The collector stops when a table, place, group or month has another name than expected, and then saves nothing.
- It also saves nothing while some tables do not have the newest month yet, or not for every place. On the tenth day of
  the month it then fails.
- The change in a year is there for each month since 2024, and before that only for December. The site does not calculate
  the other months from the changes by month. After BPS changes its list, that is wrong by up to 0.7 points for Indonesia
  in December 2008 and 2.8 points in 1998, and by up to 12 points for a city.
- The list of cities and products of BPS changes every few years. So the history of a city can start late, and its line
  can jump: Bandung goes from 0.63% in December 2023 to 1.90% in January 2024.
- Some old numbers do not fit each other: the months of 2010 give 6.55% for Indonesia, and the official year is 6.96%.
  The files keep the numbers of BPS.

## Income, Spending and Poverty

- `scrapers/income.js` reads these tables of BPS once a month, with the same key: 583 (wages), 945 (spending), 624 (the
  poverty line) and 621 (the share of poor people). The last two do not have the whole country, which comes from 182 and
  184. It also reads 2824 (the unemployment rate) and 2205 (the human development index). `data/income/places.csv` has the
  number and the name that BPS uses for each province, city and regency, and in `other_name` the name that some tables use.
  A place that moved to a new province of Papua has two numbers, so two rows. When both have a value, it must be the same.
- Table 945 has no numbers for its cells, only HTML. The collector checks that food and other spending add up to the total.
- It saves nothing when a table, place or column has another name, or when a new or changed number is twice as high or
  low as the one before it, or the same in rupiah. The unemployment rate of a small regency often doubles, so there the
  limit is 10 points. The index may rise by a quarter at most, and fall by a fifth at most. When such a number is right,
  add it to the CSV by hand, and run the workflow on that branch before the merge. A new year waits until BPS has it for
  every place that the year before has. A newest row that was added by hand stops the run while it lacks one of those
  places. The run fails when BPS is months later than in 2026.
- One number is not from table 583: it repeats the wage of February 2025 in Jakarta in August. Table 2475, by industry, has
  Rp5,903,603 there. In December 2026, all other wages in both tables were the same, except that 2475 did not have West
  Kalimantan in February 2025. Two numbers are left out: the poverty line of
  Jember in 2004, which is Rp102 there, and the spending in West Nusa Tenggara in 2012, whose parts do not add up.
  The files keep the other old numbers of BPS: some poverty lines double from 2004 to 2005, and Nduga has the same one in
  2014 and 2015.
- The unemployment rate is that of August, from Sakernas. It starts in 2018: for 2017, table 2824 has other numbers for
  the provinces than table 543, the one of the provinces. Table 543 also has February, which cities do not have. Table 2824
  can be later than table 543: a new year waits until every city has it.
- The index is the one of the new method, with the life expectancy of the long form of the 2020 census, from 2020. Table
  413 has the older one up to 2024, with other numbers, and table 7 an even older method. The site never joins them.
- Before the split of Papua, Papua and West Papua were larger: before 2022 for the index, and before 2024 for the other
  numbers. Their histories on the site have a line there.
- BPS counts employees with a regular employer, whatever their working hours, and not casual workers. So the average can be
  lower than the minimum wage.
- Some provincial offices of BPS publish spending or wages by city, each in its own form. The site does not have these.

## The Minimum Wages

- The data site of the Ministry of Manpower does not answer GitHub. A small Rust program in a container at home saves its
  Excel files with the UMP in `data/wages/files`, once a day: see [`home-fetcher`](home-fetcher/README.md).
- `scrapers/kemnaker.js` reads all these files, and writes `data/wages/provinces.csv` again. The four provinces of 2022 start in 2024. The ministry has no UMP for Central Java,
  Yogyakarta and East Java in 2016.
- Each file also has the average of all provinces. The collector saves nothing when that is not the average of the
  numbers it read, when the title names other years than the sheet, when a province has no wage in the newest year, or
  when a saved number is no longer there.
- From April, it fails while the ministry has no wages of that year yet.
- `data/wages/cities.csv` has the minimum wages of cities and regencies (UMK), from the PDF decisions of the governors, or from
  news.
  `data/wages/decisions.json` has one entry for each province and year: the `files` with their number and address, the UMP
  of that year, and the places `without` a wage of their own. The UMP applies there. In some provinces each place has its
  own decision, so the entry has more files. `unknown` has the places that no file names. `umpUrl` is the source
  of a UMP that the ministry does not have yet: the decision or official news, or else a newspaper.
- When only the UMP is known, `files` is empty and all places are `unknown`. Before you add such a UMP, find it in two
  sources that do not copy each other. The list that the ministry shares in December is one of them, and can be wrong:
  for 2027 it has the UMP of 2025 for Papua Pegunungan. That province and Papua Barat, which has only a proposal, are
  not in `decisions.json` yet. The ministry's list for 2027, as a newspaper printed it, is the second source of each UMP:
  <https://www.metrotvnews.com/read/bVDC6QO0-cek-daftar-lengkap-ump-2027-seluruh-provinsi-di-indonesia>.
- Files with `isMinistry` are the regulation about the wage subsidy. For each province with a UMP above Rp3,500,000, its
  annex says which cities and regencies have a UMK and which have none. In the other provinces it names only the places
  with a UMK above that amount. It appeared in October 2026 (number 16) and in December (number 18), so it helps only
  when the decisions of the governors are hard to find. In 2026 all its 30 wages for Java are the same as in the
  decisions.
- **Once a year**, when a governor decides (from late November to 31 December), add the decision to that list and run
  `node scrapers/decisions.js`. It reads only what is new, or has another number. It stops when the heading of the file
  has another number or year, when a place is not in a file, `without` or `unknown`, or when a wage is lower than the
  UMP. For a scan without text, it asks you to type the rows into `cities.csv` by hand. Do the same when the text of a
  scan is full of errors, as in Lampung, and add the wages to the test. The site does not build while a decision in the
  list was not read. To read a corrected file with the same number, delete its rows first, or type them again for a
  scan.
- Some labour offices share their decisions in a public Google Drive folder: NTB from
  [its page of decisions](https://disnakertrans.ntbprov.go.id/keputusan-gubernur/), and North Sumatra from
  `bit.ly/upahminimumsesumut2026`. The scan of the decision about Ambon is a copy from
  [Pak Agus](https://pakagus.com), because the legal archive of Maluku has an expired certificate. The scans of 2027
  about Bali and Bengkulu are copies from [Teman Karir](https://www.temankarir.com), because the official sites do not
  have them yet.
- Files with `isNews` are news on the site of a provincial government that has all wages of the province, typed by hand.
  Their number comes from other news and only joins the two files; for East Kalimantan it is the number of an announcement,
  so the site does not show it. The amounts there can be without the cents. When the decision itself appears, use that one.
- Files with `paper` are news of a newspaper or a local government, typed by hand, for a decision that we could not find.
  Look for the decision itself later: 15 provinces of 2027 have such a file. Use a wage only when a second source has the
  same amount, and when the news has the number of the decision, says that the governor signed it (Jambi), or has a list
  whose other wages match their decisions (South Sumatra). A proposal of a wage council is not enough. "No decision found
  yet" does not mean `without`. Some places are `unknown` on purpose: the newspapers have a wage of 2027 for Tanjung
  Jabung Timur that does not match its own rise, and Antara could not verify those of Bulungan, Malinau and Tana Tidung.
- A file with `namesOthers` says which places have no wage of their own in a province with more files.
- The UMP of Central Sulawesi for 2027 is Rp3,452,372 in the list of the ministry, but its labour office says that it was
  rounded to Rp3,453,000. Compare it with the decision, or with the file of the ministry in January.
- `.github/workflows/decisions.yml` fails in January and February while a province has no wage of the new year, or
  no new decision about its cities although it had one before, or while a city with a wage last year is `unknown`.
- `data/wages/khl.csv` has the cost of a decent life (KHL), typed by hand. The ministry published it on Instagram in
  December 2025, and Medcom and Kontan have the same 38 numbers. The site compares the KHL of a year with the UMP of the
  next one, because the governors do the same. **Once a year**, add a row when all provinces are known, and name its
  source in `src/pages/[...lang]/sources/index.astro` and `khl_method` in `messages/`. The site shows it as soon as it has
  the UMP of the next year. A year of only some provinces does not work.
- What a wage buys is the UMP divided by the average price today in the province, from the survey of the Ministry of Trade.

## Our Living Wage

`/upah/layak/` has our own estimate of what a family needs per month in each city and regency. Three steps, all in
`src/lib/living-wage-steps.js`:

1. Food for one adult per day: 11 foods in the amounts of the
   [Healthy Diet Basket](https://doi.org/10.4060/cc1169en) of the FAO, raised from 2,330 to 3,000 kcal.
2. A family of 2 adults and 2 children eats as much as 3 adults, for 365 / 12 days.
3. That food is 45% of what the family needs. The result is rounded to Rp10,000.

The 3,000 kcal, the 3 adults and the 45% are those of the Asia Floor Wage Alliance. The rest is our choice:

- `data/living-wage/foods.csv` has the foods. `kcal` is the energy that one adult gets from a food in a diet of 2,330 kcal,
  `energy` is the energy of 100 grams, and `edible` is the percentage that can be eaten. These two come from the food in
  `table_code`. Chicken has the numbers of a thigh with its bone, because the market sells it with bones. A litre of oil
  weighs 0.9 kg.
- `scrapers/living-wage.js` runs on the 5th of each month, and again on the next two days when that failed. It saves the
  middle price of the last month in each city in `data/living-wage/prices.csv`. For rice, eggs, chicken and oil it uses
  the daily prices in `data/sp2kp`. It saves nothing when a food has a price in fewer than 350 cities, or no normal price in a province, or when its middle price changed by more
  than 1.6 times. When such a change is right, run it with `--accept tempe,kangkung`, or start the workflow by hand with these foods.
  It reads the month after the last saved one, so a month that failed comes first. `--month 2026-11` reads the last month again.
- A price that is more than 5 times higher or lower than the middle price of its province counts as a mistake. In a province
  with fewer than 3 prices, the middle price of the country decides that. A place without a price, or with a mistake, gets
  the middle one of the normal prices in its province. The page marks these prices.
- `UNION_WAGE` in `src/lib/living-wage.js` has the number of the unions. They publish a new one every year or two: change it
  by hand.
- We do not use the numbers of WageIndicator and the Anker Research Institute, because their terms do not allow it.

## Is a Salary Enough?

`/gaji/` compares a pay with the need of a family of another size, by the same steps: food for each adult, with a child as half
an adult, is 45% of all. The calculation runs in the browser, and the pay is never sent, saved or put in the address. Within
5% of the need, the page says that the two are almost the same, because the need is an estimate.

## Rent, School Fees and Fares

- BPS has no table with these prices. They are in two of its yearly books *Harga Konsumen Beberapa Barang dan Jasa Kelompok …*:
  the one about *Perumahan, Air, Listrik, dan Bahan Bakar Rumah Tangga* has the rent, and the one about *Kesehatan,
  Transportasi, dan Pendidikan* the school fees and fares. They come out between April and June of the next year.
- `scrapers/books.js` looks for the new books once a month with the BPS WebAPI, reads the tables from the PDF files, and adds
  rows to `data/rent`, `data/school` and `data/transport`. It fails when the title of a book has changed, or when a book is not
  there in September.
- It saves nothing when one of the 150 places is missing or has another name than in `data/inflation/places.csv`, or when the
  average of the 12 months is not the one in the book. An empty cell: BPS has no price there.
- A problem in one book does not hold back the other: each has its own job in `.github/workflows/books.yml`.
- BPS does not say how large the houses are, which school it asks, or how far a ride goes. It writes that large differences
  between cities come from the quality of what people use there, so we do not calculate how much more expensive one city is.
  The rent of a single room (kos) is not in the books.
- A school fee of more than 5 times the middle value, or less than a fifth of it, gets a note on the site. The number in the
  file is the one of BPS. We compared 2025 with the book of 2024: from primary school to university, 94% to 100% of the fees
  changed by less than 25%, so these are not reading mistakes. For kindergartens it is 77%.
- The fare inside a city is there for only 86 places.

## The Water Prices

- `data/water/prices.csv` comes from the four books *Buku Kinerja BUMD Air Minum 2024* of the Ministry of Public Works, which
  has them in [this list](https://linktr.ee/bukukinerja). Their numbers are for 2023. The open data portal of the ministry has only
  the number of companies in each province, so nothing updates this file: a new year needs new books and work by hand.
- `price` is the income from water, with fixed and administration costs, divided by the cubic metres that were sold to all
  customers. `volume` and `page` say where the company is in the books. It also depends on how many businesses there are, so the
  site does not rank the cities by it.
- We checked each price with the table of its province, and with the cost and percentage on the page of the company. Two pages
  had another price than both of these, so we use the one of the table: Barito Selatan (4,796) and Tual (5,627).
- The book writes "Kota Banjar" for the second place of PT Air Minum Intan Banjar. That is Banjarbaru, next to Kabupaten Banjar.
  Tirtanadi, of the province of North Sumatra, is used for Medan, and Tirta Kepri for Tanjungpinang. PAM JAYA is all of
  Jakarta.

## The Fuel Prices

- The price page of Pertamina reads `https://api.web.mypertamina.id/price`, which needs no login. It refuses GitHub's
  runners, so the container at home saves the answer in `data/fuel/source` when it changed: see
  [`home-fetcher`](home-fetcher/README.md). It saves the date in
  `checked.txt` with each new answer, and every Monday.
- `scrapers/pertamina.js` reads that answer, and adds a row to the files in `data/fuel/prices` when a price changed. It
  saves nothing when a region or a fuel has another name than in `data/fuel/regions.csv` and `fuels.csv`, when the list
  is older than the last one, or when a price is gone, doubled or halved. When a fuel is really no longer sold in a
  region, add the row by hand. It fails when the last date is older than 15 days.
- `data/fuel/list.json` has the date of the last list, and the last day when it was seen. When a new list starts more
  than 15 days after that day, the old row ends there, also when the prices are the same, because a change between them
  can be missing. When that day is older than 15 days, the pages show it next to the date of the list.
- The history until February 2025 was read once from about 70 copies of the old price page
  (`https://mypertamina.id/fuels-harga`) at the Internet Archive:
  - Until March 2023 most of these pages had no date. Then a row starts on the day of the first copy with that price.
  - A row ends on the day before the next one, or after a gap of more than 35 days on the day of the last copy. This
    also counts for Pertalite and Biosolar, whose prices were the same before and after each gap since September 2022.
    Where their rows go on in 2023 and those of other fuels stop, a later copy says since when the price counts.
  - From June 2023, the page had the cities around Jakarta on their own, up to Rp100 cheaper than their province. The
    files do not have these. Column `31` then has the price of the five cities of Jakarta.
  - The numbers are those of the page, also when they look wrong: in September 2023, Pertamax Turbo in Papua kept its
    price while it rose everywhere else, and from April to August 2023, Pertamina Dex in Bangka Belitung had the price
    of Java. A region that is missing for some months, such as Aceh for Biosolar in 2025, was missing there too.
- Not in the files: Pertamax at a Pertashop, and Biosolar without subsidy, which is sold in one province.

### Shell, BP and Vivo

- `data/fuel/stations.csv` has a row for each time that a price of a company changed: `from` is the first day when we saw
  these prices, and `seen` the time of the last list. An empty cell means that the fuel was not in the list.
- `scrapers/stations.js` reads the page of Shell, and the lists of BP and Vivo in the newest articles of two newspapers.
  The site of BP refuses programs, and we found no site of Vivo. Only the numbers are used, never the text.
- A list in an article only counts when it has every fuel of the company, with a price or with "-". When a company stops
  selling a fuel, take it out of `src/lib/station-names.js`.
- It does not save a price that rose or fell by more than half. When two lists of a company on one day are different, it
  saves the later one and fails, so that somebody looks. It also fails when a source has a problem, or when nobody saw
  the prices of a company for 45 days. Then add the row by hand.

### LPG

- The page of Pertamina Patra Niaga reads
  `https://pertaminapatraniaga.com/api/api/v1/post/get-by-slug/page/harga-terbaru-lpg`, which needs no login. It refuses
  GitHub's runners too, so the container at home saves the answer in `data/lpg/source`, with the date in `checked.txt`.
- `scrapers/lpg.js` reads that answer, and adds two rows to `data/lpg/prices.csv` when a price changed. It saves nothing
  when the page has other parts, when a region has another name than in `data/lpg/regions.csv`, or when a price is gone,
  doubled or halved. When such a price is right, add the rows by hand. It fails when `checked.txt` is older than 15 days.
- `data/lpg/list.json` has the date of the last good list, and the last day when it was seen. When that day is older than
  15 days, the pages show it. A list that Pertamina publishes before its first day waits until then.
- We have no source for the subsidised cylinder of 3 kg. Its highest price is in decisions of governors, regents and
  mayors, and shops ask more.

## The Electricity Prices

- `data/electricity/household.csv` has one row for each quarter, typed by hand. The site of PLN does not answer GitHub, and
  its price list is a scan. A column is the lowest power of a group, in volt-ampere.
- **Every three months**, open [the page of PLN](https://www.pln.co.id/pelanggan-id/tarif-tenaga-listrik-id/penyesuaian-tarif-id)
  and add a row, also when the prices are the same. PLN can publish its list weeks after the quarter starts; the news of the
  Ministry of Energy has the prices earlier. `.github/workflows/electricity.yml` fails on the fifth day of a quarter while
  its row is missing, and the page then says that the prices are old.
- The prices with a subsidy change only with a new regulation. Those for a monthly bill are in `src/lib/electricity.js`.

## The Survey of the Ministry of Trade

- `scrapers/sp2kp.js` asks the public price tables of SP2KP for one food in one province at a time, with a pause of a
  second. These tables need no login. The download button of SP2KP first asks who you are; the collector does not use it.
- `data/sp2kp/foods.csv` has the foods. `bank_food` is the similar food at Bank Indonesia, for the column "Against BI" on
  the page of a city. Rice has none, because "medium" is not the same quality in both surveys. Cooking oil has none,
  because its unit at Bank Indonesia is not clear.
- Some regions send the same price for months. The map and the pages show since when a price is the same.
- The national number of the ministry is different from our average: since 2026 it weighs the provinces by consumption.
- The collector stops when a food or a region has another name than in `foods.csv` and `regencies.csv` (`source_name`),
  and at a day that it did not ask for. It can ask for at most a year at once.

## Comparison With an Online Shop

[The comparison page](https://biayahidup.datatins.com/perbandingan/) shows the survey in Jakarta beside the prices of
[Sayurbox](https://www.sayurbox.com), an online shop that delivers there. The shop's prices are used only on that page,
never in the averages, the map or the downloads.

- `data/shop/products.csv` has one normal product for each of 12 foods: the largest pack up to 1 kg, or 5 kg for rice. A
  change of a product goes into this file.
- `data/shop/prices.csv` has the price of the pack on each day, and the amount in the pack: kg, or litre for cooking oil.
  An empty price means out of stock. No row means that the price could not be collected. The page shows the newest day
  with a row for every product.
- `scrapers/sayurbox.js` opens these 12 product pages once a day, with a pause between them. The `robots.txt` of the shop
  allows these pages. A price is not saved, and the run fails, when the product has another name (the name has the size
  of the pack), when the place of delivery has changed, or when the price is more than 2.5 times, or less than 0.4 times,
  the last one. The first price of a food is compared with the survey. A real jump needs a row by hand.
- After a change in `products.csv`, also check the amount, and run `node scrapers/sayurbox.js` in the same pull request.
  Without new prices, the page is empty until the next day.
- A pack of eggs weighs 0.9 to 1 kg and counts as 0.95 kg. Cooking oil has no difference, because the survey does not say
  clearly if its price is per kg or per litre.

This project does not work with Sayurbox. The rights to its prices stay with Sayurbox.

## How We Calculate

The same way for both food surveys:

- **Average:** first the cities of each province, then all provinces, as Bank Indonesia does. A province with ten cities
  counts as much as one with two. Bank Indonesia still has the 34 provinces from before 2022, and the Ministry of Trade
  the 38 of today.
- **Missing cities:** a city that did not report keeps its last price, for at most 14 days. Without this, a day with few
  reports looks like a change of the price. On the evening of 24 December 2026, only 26 of 100 cities had reported green
  bird's eye chili. The official average was 25% lower, but the price in those 26 cities fell by only 0.8%.
- **Typing errors:** we leave out a price that is more than 2.5 times, or less than 0.4 times, both the price before and
  the price after it. That is about 1 in 35,000 prices. Real jumps last longer and stay. A big jump on the newest day
  waits for the next survey. The CSV files keep every original number; the JSON files leave these errors out.
- **Unit:** the price table of the source says kg for cooking oil, but its explanation says litre. We follow the table.
- **History:** the survey grew from about 80 to 110 cities. Going back from today, the average only follows the change in
  the cities that have a price on both days, so a new city is not a change of the price. Old values can therefore differ
  from the official ones.

## Update the Data

```bash
npm run scrape                                          # Bank Indonesia, from the files saved at home
npm run scrape -- --from 2020-01-01 --to 2020-12-31     # another range, only from a home connection
node scrapers/sp2kp.js                                  # the Ministry of Trade, from 14 days before the last saved day
node scrapers/sayurbox.js                               # the online shop, today
node scrapers/bps.js                                    # inflation, this year and the last one
node scrapers/bps.js --from 1979                        # inflation, everything
node scrapers/income.js                                 # income, spending and poverty, this year and the last one
node scrapers/income.js --from 2004                     # income, spending and poverty, everything
node scrapers/kemnaker.js                               # minimum wages, from the saved files
node scrapers/decisions.js                              # minimum wages of cities, only new decisions
node scrapers/books.js                                  # rent, school fees and fares, last year
node scrapers/living-wage.js                            # the food prices of our living wage, the last month
```

GitHub Actions reads the survey of Bank Indonesia when the container at home sends it in the evening (see [`home-fetcher`](home-fetcher/README.md)). It collects the Ministry of Trade and the shop once a day, inflation on the first ten days of each month, income and spending and the food of the living wage once a month, and reads the minimum wages when a new file arrives. It commits the changes. Cloudflare then builds the site.

The collector of Bank Indonesia stops at an unknown city, a price it cannot read, or when a food has no price for 10 days. For a new city, add a
line to `data/cities.csv`.

## Visits

[PagePatrol](https://github.com/risan/pagepatrol), the site owner's own analytics at `patrol.risanb.com`, counts the visits without cookies, and clicks on the buttons with a name in `data-pagepulse-click`. The script tag is in [`src/layouts/Base.astro`](src/layouts/Base.astro). PagePatrol accepts visits only from `biayahidup.datatins.com`, and the script does nothing on localhost.

## Error Reports

Errors in the browser go to [PagePatrol](https://github.com/risan/pagepatrol), the site owner's own error tracker at `patrol.risanb.com`. This happens only on `biayahidup.datatins.com`, never on localhost or a preview. [`src/lib/errors.js`](src/lib/errors.js) starts it.

A report holds the error and its stack, the page address without the part after `?` or `#`, the browser, the screen and window size, and up to 15 recent steps: pages opened, the kind of control clicked, and failed requests. Quoted text, links, email addresses and numbers are removed from error messages, because they can hold what a visitor typed.

The build makes source maps, so that a report shows the original file and line. A build of `main` in Workers Builds uploads them with the build secret `OOOPS_UPLOAD_TOKEN`, which only production builds may have. Every build then deletes the maps from `dist/`, because they are not public.

Do not edit `src/vendor/pagepatrol`. To update it, run `npm run export -- https://patrol.risanb.com /path/to/biaya-hidup/src/vendor/pagepatrol` in the folder `client` of PagePatrol.

## Develop

```bash
npm ci
npm run dev
npm test
npm run build
npm run test:e2e
```

| Path | Contents |
|---|---|
| `data/retail/<food>/<year>.csv` | The prices as collected |
| `data/retail/saved.txt` | The last day on which every food has prices. The container at home starts two weeks before it |
| `data/sp2kp/<food>/<month>.csv` | The prices of the Ministry of Trade as collected |
| `data/{foods,cities,provinces}.csv` | The names and codes. `regencies.csv` has all 514 cities and regencies |
| `data/borders/` | The borders for the map, from [Wilayah ID](https://github.com/risan/wilayah-id) |
| `data/shop/` | The products and prices of the online shop |
| `scrapers/` | The collectors |
| `src/lib/prices.js` | The calculations |
| `src/` | The site: Astro, Vue and MapLibre |

The design is shared with the sister sites: the list of equal files is in the README of [wilayah-id](https://github.com/risan/wilayah-id#deployment).
