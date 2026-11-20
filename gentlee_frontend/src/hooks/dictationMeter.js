// The recognizer's RMS scale varies by device. Learn the room level per
// session and use separate opening and closing thresholds to prevent flicker.
export function createDictationMeter() {
  let floor;
  let loudSamples = 0;
  let open = false;
  let level = 0;

  return rms => {
    if (!Number.isFinite(rms)) return level;
    if (floor === undefined) floor = rms;

    const aboveFloor = rms - floor;
    if (aboveFloor >= 3.5) loudSamples += 1;
    else loudSamples = 0;
    open = open ? aboveFloor > 1.75 : loudSamples >= 2;

    if (!open && loudSamples === 0) {
      floor += aboveFloor * (aboveFloor < 0 ? 0.28 : 0.06);
    }

    const target = open ? Math.min(1, (aboveFloor - 1.75) / 8.25) : 0;
    level += (target - level) * (target > level ? 0.58 : 0.26);
    if (!open && level < 0.025) level = 0;
    return level;
  };
}
