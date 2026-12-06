// Whether the log stands at its end is read off the boxes the rows are painted
// in, and the affordance that answers for it is a box of its own: drawing it or
// hiding it moves the very boxes the next reading is taken off. Answering a
// reading that changed the chip therefore lets the chip and the reading trade
// places on every piece of an answer until React stops the pair — which is the
// update-depth limit, and a log that flickers.
//
// So a reading that changes the chip is answered once, and the move the chip
// makes in answer is not answered at all: the reading it calls for is skipped,
// and the figure it would take off moved boxes is not even asked for.
//
// This is that decision, kept apart from the hook so it can be read without a
// renderer drawing anything.

/** Where the end chip stood at the last reading, and whether one is owed. */
export interface EndStanding {
  /** What the last answered reading said: whether the log stood at its end. */
  stood: boolean;
  /** Whether the next reading is the chip's own move's echo, to be skipped. */
  owed: boolean;
}

/** What one effect run did: the standing it leaves, and the answer it gives. */
export interface EndTurn {
  standing: EndStanding;
  /** The figure to answer with, or null when this turn answers nothing. */
  answer: boolean | null;
}

/**
 * Weighs one effect run against the standing it found.
 *
 * `figure` reads where the log stands, and is asked for only when this turn is
 * one to answer: a reading that is the chip's own move's echo takes no figure
 * at all, because the boxes it would be read off have just moved under it.
 */
export function answerEndReading(
  standing: EndStanding,
  figure: () => boolean,
): EndTurn {
  // The chip's move called for this run. It is skipped, and the run after it is
  // owed again — one reading of the chip's own, never two.
  if (!standing.owed)
    return { standing: { ...standing, owed: true }, answer: null };
  const atEnd = figure();
  // The figure says what the chip already says. Answering it would draw the same
  // box again, and a draw that changes nothing asks for no reading of its own.
  if (atEnd === standing.stood) {
    return { standing: { ...standing }, answer: null };
  }
  return { standing: { stood: atEnd, owed: false }, answer: atEnd };
}

/** The standing a log opens with: at its end, and the first reading owed. */
export function endStandingAtRest(): EndStanding {
  return { stood: true, owed: true };
}
