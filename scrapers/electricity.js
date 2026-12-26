// Fails while the electricity prices of this quarter are missing. PLN does not answer GitHub, and its price list is a scan,
// so somebody types them.
import { currentPrices } from '../src/lib/electricity.js';

const { until, isOld } = currentPrices();

if (isOld) {
  throw new Error(
    `The electricity prices end on ${until}. Add a row to data/electricity/household.csv: see README.md.`,
  );
}

console.log(`The electricity prices count until ${until}`);
