/** Positions on known opening lines: position key -> "ECO Name", or 0 if the position has no name. */
export type OpeningBook = Record<string, string | 0>;

/** A FEN without the move counters, so transpositions compare equal. */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/**
 * `book[i]` says whether move i is a book move: it and every move before it stayed in the book.
 * `name` is the most specific opening reached.
 */
export function findOpening(fens: string[], openings: OpeningBook): { book: boolean[]; name: string | null } {
  let inBook = true;
  let name: string | null = null;
  const book = fens.slice(1).map((fen) => {
    const hit = openings[positionKey(fen)];
    if (typeof hit === 'string') name = hit;
    inBook &&= hit !== undefined;
    return inBook;
  });
  return { book, name };
}
