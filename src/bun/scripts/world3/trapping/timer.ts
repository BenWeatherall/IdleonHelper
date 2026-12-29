// The times of the traps as the view names them, such as "20m", "8h" or "5d".

export const parseTimerToMs = (timer: string): number => {
  const match = timer.match(/^(\d+)([mhd])$/);
  if (!match) {
    throw new Error(`Invalid timer format: ${timer}`);
  }

  const value = Number.parseInt(match[1]!, 10);
  const unit = match[2]!;

  switch (unit) {
    case "m":
      return value * 60 * 1000;
    case "h":
      return value * 60 * 60 * 1000;
    case "d":
      return value * 24 * 60 * 60 * 1000;
    default:
      throw new Error(`Unknown timer unit: ${unit}`);
  }
};
