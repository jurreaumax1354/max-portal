export const lessons = [
  { id: "mate", title: "Finish in one move", fen: "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1",
    prompt: "White: king g6, queen f7. Black: king h8. Find a move that gives check and leaves Black with no legal reply." },
  { id: "stalemate", title: "Recognise stalemate", fen: "7k/8/5K2/6Q1/8/8/8/8 w - - 0 1",
    prompt: "White: king f6, queen g5. Black: king h8. Find a move that leaves Black with no legal reply, without giving check." },
] as const;
