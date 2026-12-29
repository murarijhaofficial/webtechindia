import {result} from './seo-shared.ts';

const metrics = [
  {label: 'LCP', unit: ' ms', good: 2500, poor: 4000, code: 'LARGEST_CONTENTFUL_PAINT_MS'},
  {label: 'INP', unit: ' ms', good: 200, poor: 500, code: 'INTERACTION_TO_NEXT_PAINT'},
  {label: 'CLS', unit: '', good: 0.1, poor: 0.25, code: 'CUMULATIVE_LAYOUT_SHIFT_SCORE'}
] as const;

type FieldData = {id?: string; metrics?: Record<string, {percentile?: number}>};
export type PageSpeedFieldData = {loadingExperience?: FieldData; originLoadingExperience?: FieldData};

function report(source: string, label: string, measurements: (number | undefined)[]) {
  const readings = metrics.map((metric, index) => {
    const value = measurements[index];
    const status = value === undefined ? 'unavailable' : value <= metric.good ? 'Good' : value <= metric.poor ? 'Needs improvement' : 'Poor';
    return {metric, value, status};
  });
  const failing = readings.some(reading => reading.status === 'Needs improvement' || reading.status === 'Poor');
  const incomplete = readings.some(reading => reading.value === undefined);
  const assessment = failing ? 'Does not meet all good thresholds' : incomplete ? 'Insufficient data' : 'Meets all three good thresholds';
  return result([source, label, 'Assessment: ' + assessment, ...readings.map(({metric, value, status}) =>
    metric.label + ': ' + (value === undefined ? status : value + metric.unit + ' | ' + status))].filter(Boolean).join('\n'));
}

export function manualVitals(target: string, device: string, values: string[]) {
  const numbers = values.map(value => {
    if (!value.trim()) return undefined;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) throw Error('Use nonnegative numbers for your 75th-percentile measurements.');
    return number;
  });
  return report('Source: supplied p75 field measurements (' + device + ')', target, numbers);
}

export function pageSpeedVitals(data: PageSpeedFieldData, device: string) {
  const read = (field: FieldData | undefined) => metrics.map(({code}) => {
    const sample = field?.metrics;
    const value = sample?.[code]?.percentile ??
      (code === 'INTERACTION_TO_NEXT_PAINT' ? sample?.EXPERIMENTAL_INTERACTION_TO_NEXT_PAINT?.percentile : undefined);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
    return code === 'CUMULATIVE_LAYOUT_SHIFT_SCORE' ? value / 100 : value;
  });
  const page = read(data.loadingExperience);
  const origin = read(data.originLoadingExperience);
  const hasPage = page.some(value => value !== undefined);
  if (!hasPage && !origin.some(value => value !== undefined)) return;
  const label = hasPage ? 'page' : 'origin';
  const id = (hasPage ? data.loadingExperience : data.originLoadingExperience)?.id ?? '';
  return report('Source: Chrome UX Report via PageSpeed Insights | ' + label + ' field data (' + device + ', p75)', id, hasPage ? page : origin);
}
