//@ backend dafny

// A timeout is a budget of seconds the machine was awake, not of wall clock.
// runBounded reads the clock at every poll and charges the budget for the gap
// since the last reading, through these two functions. Pure, and proven: the //@
// lines are contracts Dafny checks through LemmaScript (`bun run prove`), and
// proofs/src/lib/budget.dfy carries what follows from them over a whole run:
// with no gap longer than the tolerance the charges add up to the last reading
// minus the first, a suspend costs the tolerance and no more, and the command
// is stopped less than one tolerance past its budget.

/** The longest gap that counts as time the command had: POLL_GAP_MAX, or 60 when it is not a tolerance. */
export function gapCap(pollGapMax: number): number {
  //@ contract Never an opt-out: a setting of 0 or less is the default, because no cap is the defect.
  //@ ensures \result >= 1
  //@ ensures pollGapMax >= 1 ==> \result === pollGapMax
  return pollGapMax >= 1 ? pollGapMax : 60;
}

/** The seconds one poll charges: the gap since the last reading, held to between 0 and `cap`. */
export function charged(last: number, now: number, cap: number): number {
  //@ contract A clock set back costs nothing, a suspend costs the cap, and any other gap costs itself.
  //@ ensures cap >= 0 ==> 0 <= \result && \result <= cap
  //@ ensures cap >= 0 && now <= last ==> \result === 0
  //@ ensures last <= now && now - last <= cap ==> \result === now - last
  //@ ensures cap >= 0 && now - last > cap ==> \result === cap
  const gap = now - last;
  if (gap < 0) return 0;
  if (gap > cap) return cap;
  return gap;
}
