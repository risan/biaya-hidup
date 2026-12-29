import assert from 'node:assert/strict';
import test from 'node:test';
import { provinces } from './data.js';
import {
  checkDecisions,
  cityRows,
  cityWage,
  cityWageChange,
  costYear,
  decisions,
  decisionsOf,
  fileOf,
  MINISTRY_URL,
  minimumWageOf,
  provinceWageIn,
  umpOf,
  wageOf,
  provinceWages,
  wageYear,
} from './wages.js';

test('every province has a wage of the newest year, from the highest to the lowest', () => {
  assert.equal(provinceWages.length, provinces.length);
  assert.ok(
    provinceWages.every(({ history, wage }) => history.at(-1).year === wageYear && history.at(-1).wage === wage),
  );
  assert.deepEqual(
    provinceWages.map(({ wage }) => wage),
    provinceWages.map(({ wage }) => wage).toSorted((a, b) => b - a),
  );
});

test('a province has the official numbers, and the history starts with its first wage', () => {
  const { history } = wageOf({ provinceCode: '34' });

  // The ministry has no wage for Yogyakarta in 2016.
  assert.deepEqual(history[0], { year: 2017, wage: 1337645.25 });
  assert.deepEqual(
    history.find(({ year }) => year === 2026),
    { year: 2026, wage: 2417495 },
  );
  assert.equal(wageOf({ provinceCode: '94' }).history[0].year, 2024);
});

test('a wage buys more rice than beef in every province', () => {
  for (const { name, buys } of provinceWages) {
    const amountOf = (id) => buys.find((food) => food.id === id).amount;

    assert.ok(amountOf('beras-medium') > amountOf('daging-sapi'), name);
  }
});

test('a decision counts from its own year, and the one of the next year is known before', () => {
  const yearsOf = (province, year) => {
    const { current, next } = decisionsOf(province, year);

    return [current?.year, next?.year];
  };

  assert.deepEqual(yearsOf('33', 2026), [2026, 2027]);
  assert.deepEqual(yearsOf('33', 2027).at(0), 2027);
  // A province whose first decision is about the next year.
  assert.deepEqual(yearsOf('33', 2025), [undefined, 2026]);
  assert.deepEqual(yearsOf('31', 2026), [undefined, 2027]);
});

test('a city has its own wage and the change of it, or none', () => {
  assert.equal(cityWage('33.74', { year: 2026 }), 3701709);
  assert.equal(cityWage('33.05', { year: 2027 }), null);
  assert.equal(cityWageChange('32.73', { year: 2026 }), 4737678 / 4482914.09 - 1);
  assert.equal(cityWageChange('33.05', { year: 2027 }), null);
});

test('a decision that was not read, lost a place, or changed its number stops the build', () => {
  const only = decisions.filter(({ province, year }) => province === '33' && year === 2027);

  assert.doesNotThrow(() => checkDecisions(only, cityRows));
  assert.throws(() => checkDecisions([{ ...only[0], year: 2030 }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([{ ...only[0], files: [{ number: '1' }] }], cityRows), /cities.csv/);
  assert.throws(
    () => checkDecisions([{ ...only[0], files: [...only[0].files, { number: '1' }] }], cityRows),
    /cities.csv/,
  );
  assert.throws(() => checkDecisions([{ ...only[0], without: [] }], cityRows), /cities.csv/);
  assert.throws(() => checkDecisions([...only, ...only], cityRows), /two decisions/);
});

test('an entry with only the wage of the province needs a source, and its cities are not sure', () => {
  const only = decisions.find(({ files }) => !files.length);
  const [code, ...others] = only.unknown;
  const check = (changes, rows = cityRows) => checkDecisions([{ ...only, ...changes }], rows);

  for (const umpUrl of [undefined, ' ', 'berita', 'ftp://example.com/']) {
    assert.throws(() => check({ umpUrl }), /umpUrl/);
  }

  for (const ump of [undefined, 0, 4.197134, 41_971_340, '4197134']) {
    assert.throws(() => check({ ump }), /umpUrl/);
  }

  const files = [{ number: '1' }];
  const row = { year: String(only.year), code, wage: '4400000', decision: '1' };

  for (const wrong of [
    { unknown: others },
    { unknown: others, without: [code] },
    { unknown: [`${code},${others[0]}`, ...others.slice(1)] },
    // A file that nobody read, because all places are still unknown.
    { files },
  ]) {
    assert.throws(() => check(wrong), /cities.csv/);
  }

  // A place has a wage, or it is unknown.
  assert.throws(() => check({}, [...cityRows, row]), /cities.csv/);
  assert.throws(() => check({ files }, [...cityRows, row]), /cities.csv/);
  assert.doesNotThrow(() => check({ files, unknown: others }, [...cityRows, row]));
  assert.deepEqual(minimumWageOf({ code, provinceCode: only.province }, only.year), {
    year: only.year,
    wage: only.ump,
    isOwn: false,
    isSure: false,
  });
});

test('the regulation of the ministry or news can name the places that the decisions of the governor do not', () => {
  const [decision] = decisions.filter(({ province, year }) => province === '73' && year === 2027);
  const files = decision.files.filter(({ paper }) => !paper);

  for (const kind of ['isMinistry', 'namesOthers']) {
    const later = { ...decision, files: [...files, { number: '1', [kind]: true }] };

    assert.doesNotThrow(() => checkDecisions([later], cityRows));
    assert.equal(fileOf('73.01', later).number, '1');
    assert.equal(fileOf('73.71', later).number, '1991/XI/Tahun 2026');
  }

  // Without them, no file says that the other places have no wage of their own.
  assert.throws(() => checkDecisions([{ ...decision, files }], cityRows), /No file says/);
});

test('no city wage is lower than the one of the province, and each rises a little every year', () => {
  for (const { province, year, ump, umpUrl } of decisions) {
    const official = wageOf({ provinceCode: province }).history.find((item) => item.year === year);

    assert.ok(official ? official.wage === ump : umpUrl, `${province} ${year}`);

    for (const { code, wage } of cityRows.filter(
      (row) => row.code.startsWith(`${province}.`) && Number(row.year) === year,
    )) {
      const before = cityWage(code, { year: year - 1 });
      // This also finds typing mistakes. The largest rise so far is 32%, in Pangandaran in 2027, except in Bali, where the
      // governor raised the UMP by 42%.
      const limit = province === '51' && year === 2027 ? 1.45 : 1.35;
      const [lowest, highest] = before ? [before, before * limit] : [0, ump * 3];

      assert.ok(wage >= ump && wage > lowest && wage < highest, `${code} ${year}`);
    }
  }
});

test('the wage of the province changes on 1 January, also when the ministry does not have the new one yet', () => {
  assert.deepEqual(provinceWageIn('33', 2026), {
    year: 2026,
    wage: 2327386.07,
    url: MINISTRY_URL,
    change: 2327386.07 / 2169349 - 1,
  });
  assert.equal(provinceWageIn('33', 2027).change, 2655454 / 2327386.07 - 1);
  // A province whose first decision is about the next year.
  assert.equal(provinceWageIn('31', 2026).year, 2026);
});

test('the wage of the ministry counts before the one of our decision, with its own source', () => {
  const { ump, umpUrl } = decisions.find(({ province, year }) => province === '11' && year === 2027);

  assert.deepEqual(umpOf('11', 2027, [{ year: '2026', 11: '3932552' }]), { year: 2027, wage: ump, url: umpUrl });
  assert.deepEqual(umpOf('11', 2027, [{ year: '2027', 11: '4200000' }]), {
    year: 2027,
    wage: 4200000,
    url: MINISTRY_URL,
  });
});

test('the wages that were typed from scans and news are right', () => {
  const typed = [
    // Yogyakarta, Sleman, Bantul, Kulon Progo, Gunungkidul.
    [2026, ['34.71', 2827593], ['34.04', 2624387], ['34.02', 2509001], ['34.01', 2504520], ['34.03', 2468378]],
    [2027, ['34.71', 3015487], ['34.04', 2834658], ['34.02', 2727000], ['34.01', 2726300], ['34.03', 2726000]],
    // Lampung: Bandar Lampung, Metro, Lampung Selatan, Way Kanan, Mesuji.
    [2026, ['18.71', 3491889], ['18.72', 3050498], ['18.01', 3219609], ['18.08', 3215764], ['18.11', 3227333]],
    [2027, ['18.71', 3762790], ['18.72', 3292402], ['18.01', 3479690], ['18.08', 3466015], ['18.11', 3465007]],
    // Bengkulu: Mukomuko, Bengkulu, Bengkulu Tengah, Bengkulu Utara, Rejang Lebong.
    [
      2026,
      ['17.06', 3217086],
      ['17.71', 3089218.66],
      ['17.09', 2945142.2],
      ['17.03', 2906158.92],
      ['17.02', 2841749.59],
    ],
    // South Sumatra: Muara Enim, Lahat, Musi Rawas, Musi Banyuasin, Banyuasin.
    [2027, ['16.03', 4466085], ['16.04', 4327407], ['16.05', 4326186], ['16.06', 4327806], ['16.07', 4249677]],
    // OKU Timur, OKI, PALI, Prabumulih.
    [2027, ['16.08', 4280716], ['16.02', 4222917], ['16.12', 4221652], ['16.74', 4223485]],
    // West Kalimantan: Pontianak, Kubu Raya, Mempawah, Singkawang, Sambas, Bengkayang, Landak.
    [2026, ['61.71', 3205220], ['61.12', 3100000], ['61.02', 3220801], ['61.72', 3247387], ['61.01', 3202663]],
    [2026, ['61.07', 3252580], ['61.08', 3211256]],
    // Sanggau, Melawi, Sintang, Kapuas Hulu, Ketapang, Kayong Utara.
    [2026, ['61.03', 3121747], ['61.10', 3109431], ['61.05', 3187965], ['61.06', 3106259], ['61.04', 3561801]],
    [2026, ['61.11', 3370586]],
    // The same in 2027, from Ketapang to Kapuas Hulu, as in the table.
    [2027, ['61.04', 3837128], ['61.11', 3618456], ['61.72', 3563682], ['61.02', 3533412], ['61.07', 3521047.95]],
    [2027, ['61.71', 3481574], ['61.08', 3463420], ['61.01', 3455833], ['61.05', 3413785], ['61.03', 3389655]],
    [2027, ['61.09', 3384977], ['61.10', 3369644], ['61.12', 3367918], ['61.06', 3367325]],
    // Bali: Badung, Denpasar, Gianyar, Tabanan. Then Kupang.
    [2026, ['51.03', 3791002.57], ['51.71', 3499878.78], ['51.04', 3316798.48], ['51.02', 3287678.87]],
    [2026, ['53.71', 2532852.79]],
    // Central Sulawesi: Palu, Morowali Utara, Poso, Buol. Southeast Sulawesi: Kendari, Kolaka, Konawe Utara.
    [2026, ['72.71', 3619466.72], ['72.12', 4408209], ['72.02', 3268227], ['72.05', 3198109.05]],
    [2026, ['74.71', 3516070.42], ['74.01', 3688130.26], ['74.09', 3510505.7]],
    // North Sumatra, from Mandailing Natal to Padangsidimpuan, as in the table.
    [2026, ['12.13', 3355900], ['12.03', 3567941], ['12.01', 3509004], ['12.02', 3307618], ['12.12', 3404422.49]],
    [2026, ['12.10', 3748181], ['12.09', 3531361], ['12.08', 3351403], ['12.06', 3843153], ['12.07', 4041543]],
    [2026, ['12.05', 3402892], ['12.18', 3605983], ['12.19', 3970000], ['12.21', 3478237.41], ['12.22', 3690000]],
    [2026, ['12.23', 3603415], ['12.73', 3668667.5], ['12.74', 3496856.58], ['12.76', 3229957.7], ['12.71', 4335198]],
    [2026, ['12.75', 3367913.55], ['12.77', 3416803]],
    // West Nusa Tenggara: Mataram, Lombok Barat, Utara, Tengah, Timur. Sumbawa, Sumbawa Barat, Dompu, Bima, Kota Bima.
    [2026, ['52.71', 3019015], ['52.01', 2712254], ['52.08', 2758221], ['52.02', 2741526], ['52.03', 2744628]],
    [2026, ['52.04', 2747478], ['52.07', 3136468], ['52.05', 2751290], ['52.06', 2767580], ['52.72', 2831163]],
    [2027, ['52.71', 3243569], ['52.01', 2922454], ['52.08', 2942360], ['52.02', 2936229], ['52.03', 2940540]],
    [2027, ['52.04', 2921256], ['52.07', 3201487], ['52.05', 2944706], ['52.06', 2945646], ['52.72', 3061337]],
    // Bengkulu: Mukomuko, Bengkulu, Bengkulu Tengah, Bengkulu Utara, Rejang Lebong, Kepahiang.
    [2027, ['17.06', 3484747.56], ['17.71', 3296690.585], ['17.09', 3129449.2], ['17.03', 3075587.99]],
    [2027, ['17.02', 3073636.36], ['17.08', 3069085.47]],
    // Bali: Badung, Denpasar, Gianyar, Tabanan.
    [2027, ['51.03', 4900000], ['51.71', 4787251], ['51.04', 4651719.23], ['51.02', 4589011.78]],
    // Riau, from Kuantan Singingi to Siak, as in the news.
    [2027, ['14.09', 4227430], ['14.06', 4107446], ['14.10', 4031142], ['14.07', 4031142], ['14.04', 4031142]],
    [2027, ['14.01', 4153738], ['14.05', 4138119], ['14.72', 4677769], ['14.03', 4356476], ['14.71', 4286288]],
    [2027, ['14.02', 4235647], ['14.08', 4300866]],
    // Riau Islands: Batam, Tanjungpinang, Bintan, Karimun, Lingga, Natuna, Anambas.
    [2027, ['21.71', 5816625], ['21.72', 4229356], ['21.01', 4964201], ['21.02', 4574588], ['21.04', 4229356]],
    [2027, ['21.03', 4259092], ['21.05', 4795017]],
    // East Kalimantan, from the highest to the lowest.
    [2027, ['64.03', 4620565], ['64.07', 4552526], ['64.09', 4552000], ['64.72', 4353159], ['64.71', 4316400]],
    [2027, ['64.02', 4287589], ['64.08', 4272028], ['64.01', 4082597], ['64.74', 4072934]],
    // Ambon.
    [2026, ['81.71', 3381225]],
    // North Sumatra, from Medan to Pematangsiantar, as in the news.
    [2027, ['12.71', 4595310], ['12.07', 4288986], ['12.19', 4185000], ['12.06', 4061141.39], ['12.10', 3945000]],
    [2027, ['12.22', 3907000], ['12.18', 3840823], ['12.73', 3822201.23], ['12.23', 3805495], ['12.09', 3773259.23]],
    [2027, ['12.21', 3745018.21], ['12.03', 3742949], ['12.01', 3672524], ['12.75', 3610740.12], ['12.77', 3609860]],
    [2027, ['12.05', 3599749], ['12.12', 3592993], ['12.08', 3584660], ['12.74', 3580083], ['12.13', 3579134.47]],
    [2027, ['12.02', 3504000], ['12.76', 3411691], ['12.72', 3411167]],
    // Jambi, without Tanjung Jabung Timur. From news.
    [2027, ['15.71', 4142653], ['15.05', 3924716], ['15.06', 3806920], ['15.03', 3773632], ['15.04', 3719292]],
    // Palembang, Musi Rawas Utara. From news.
    [2027, ['16.71', 4487593], ['16.13', 4333818]],
    // Central Kalimantan. From news.
    [2027, ['62.01', 4260660.07], ['62.02', 4076409.11], ['62.03', 4001636], ['62.04', 4348843], ['62.05', 4368780.84]],
    [
      2027,
      ['62.06', 4025761.21],
      ['62.07', 4338666.14],
      ['62.08', 4220762.76],
      ['62.09', 4204763],
      ['62.10', 4122279.56],
    ],
    [2027, ['62.11', 3977167], ['62.12', 4327805], ['62.13', 4011243], ['62.71', 4016320.28]],
    // South Kalimantan. From news.
    [2027, ['63.02', 4240375], ['63.71', 4206974], ['63.09', 4168368.57], ['63.72', 4154516], ['63.10', 4068115.46]],
    // Tarakan, Nunukan. From news.
    [2027, ['65.71', 5054014], ['65.03', 4052348.77]],
    // Ambon. From news.
    [2027, ['81.71', 3603997]],
  ];

  for (const [year, ...wages] of typed) {
    assert.deepEqual(
      wages.map(([code]) => [code, cityWage(code, { year })]),
      wages,
    );
  }
});

test('every province has the cost of a decent life, compared with the wage of the year after it', () => {
  assert.ok(provinceWages.every(({ cost }) => cost > 3_000_000 && cost < 8_000_000));

  const { cost, costShare, history } = wageOf({ provinceCode: '34' });

  assert.equal(costShare, history.find(({ year }) => year === costYear + 1).wage / cost);
  assert.equal(costYear === 2025 ? cost : 4_604_982, 4_604_982);
});

test('the minimum wage of a place is its own, or that of the province, and we say when we are not sure', () => {
  const read = (code) => minimumWageOf({ code, provinceCode: code.slice(0, 2) }, 2026);
  const unknown = decisions.find((decision) => decision.year === 2026 && decision.unknown?.length).unknown[0];
  const ump = (code) => provinceWageIn(code.slice(0, 2), 2026).wage;

  assert.deepEqual(read('32.73'), { year: 2026, wage: 4737678, isOwn: true, isSure: true });
  // The decision says that Aceh Selatan has none of its own.
  assert.deepEqual(read('11.01'), { year: 2026, wage: ump('11.01'), isOwn: false, isSure: true });
  assert.deepEqual(read(unknown), { year: 2026, wage: ump(unknown), isOwn: false, isSure: false });
  assert.deepEqual(read('31.71'), { year: 2026, wage: ump('31.71'), isOwn: false, isSure: true });
});
