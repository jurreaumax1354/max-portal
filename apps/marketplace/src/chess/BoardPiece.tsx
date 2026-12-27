import type { Piece } from "chess.js";

const silhouettes = {
  p: "M16 39Q21 34 21 25C13 21 16 10 24 10S35 21 27 25Q27 34 32 39Z",
  r: "M13 39L16 20 11 15V7H17V12H21V7H27V12H31V7H37V15L32 20 35 39Z",
  n: "M11 39Q12 32 21 26L25 20 16 24 11 28 6 24 14 13 17 5 22 10 26 5Q41 13 36 39Z",
  b: "M12 39Q19 35 20 28C7 21 20 12 24 6 28 12 41 21 28 28Q29 35 36 39Z",
  q: "M13 39L16 30 7 12 18 21 16 9 24 19 32 9 30 21 41 12 32 30 35 39Z",
  k: "M14 39L16 29C3 14 13 9 24 17 35 9 45 14 32 29L34 39Z",
};
const details = {
  p: "M19 26H29",
  r: "M16 20H32M17 24H31",
  n: "M18 15L21 14M27 13Q36 22 25 34",
  b: "M18 28H30M29 13L23 20",
  q: "M16 30H32M16 34H32",
  k: "M24 4V16M19 9H29M16 29Q24 25 32 29M24 17V27",
};

export default function BoardPiece({ type, color }: Piece) {
  return <svg className={color === "w" ? "ivory" : "onyx"} aria-hidden="true"
    viewBox="0 0 48 48" strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.8">
    <path d={silhouettes[type]} />
    <path d={details[type]} fill="none" strokeWidth={type === "k" ? 3 : 2} />
    {type === "q" && [[7, 12], [16, 9], [24, 6], [32, 9], [41, 12]].map(([x, y]) =>
      <circle key={x} cx={x} cy={y} r={2.4} />)}
    {type === "q" && <path d="M24 8V19" />}
    <path d="M10 43Q10 37 15 37H33Q38 37 38 43Z" />
  </svg>;
}
