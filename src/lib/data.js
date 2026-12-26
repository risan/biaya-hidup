// The regions, and the survey of Bank Indonesia.
import { createSurvey, load } from './survey.js';

const slugOf = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-|-$/g, '');

const provinceNames = new Map(load('provinces').map(({ code, name }) => [code, name]));

export const provinces = [...provinceNames].map(([code, name]) => ({ code, name }));

const readRegion = (row) => ({
  code: row.code,
  slug: slugOf(row.name),
  name: row.name,
  region: row.region,
  provinceCode: row.province_code,
  province: provinceNames.get(row.province_code),
  point: [Number(row.lng), Number(row.lat)],
});

// The source still has the 34 provinces from before 2022.
export const cities = load('cities').map((row) => ({ ...readRegion(row), sourceProvince: row.source_province }));

const cityByCode = new Map(cities.map((city) => [city.code, city]));

// All cities and regencies. One that Bank Indonesia surveys has the name and the address that it has there.
export const regencies = load('regencies').map((row) => cityByCode.get(row.code) ?? readRegion(row));

export const readFoods = (name) =>
  load(name).map((food) => ({ ...food, nameEn: food.name_en, bankFood: food.bank_food || null }));

export const foods = readFoods('foods').map(({ id, name, nameEn, group }) => ({ id, name, nameEn, group }));

export const foodName = (food, locale) => (locale === 'en' ? food.nameEn : food.name);

export const GROUPS = [...new Set(foods.map(({ group }) => group))];

export const bank = createSurvey({
  folder: 'retail',
  foods,
  regions: cities,
  provinceOf: ({ sourceProvince }) => sourceProvince,
});

export const { dates, date: DATA_DATE, foodSeries, summarize, lastDate, reportingCount } = bank;
