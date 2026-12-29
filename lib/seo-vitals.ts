import {result} from './seo-shared.ts';

const metrics = [
  {label: 'LCP', unit: ' ms', good: 2500, poor: 4000},
  {label: 'INP', unit: ' ms', good: 200, poor: 500},
  {label: 'CLS', unit: '', good: 0.1, poor: 0.25}
] as const;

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
