const integer = new Intl.NumberFormat();
const percentage = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const flowNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 });

export const formatCount = (value: number) => integer.format(value);
export const formatPercent = (value: number) => percentage.format(value);
export const formatFlow = (value: number) => flowNumber.format(value);

export function formatBytes(value: number) {
  if (value < 1024) return `${formatCount(value)} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / 1024 ** 2).toFixed(1)} MiB`;
}
