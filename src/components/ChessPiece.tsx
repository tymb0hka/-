import type { Color, PieceType } from "../chess/types";

import wK from "../assets/pieces/wK.png";
import wQ from "../assets/pieces/wQ.png";
import wR from "../assets/pieces/wR.png";
import wB from "../assets/pieces/wB.png";
import wN from "../assets/pieces/wN.png";
import wP from "../assets/pieces/wP.png";

import bK from "../assets/pieces/bK.png";
import bQ from "../assets/pieces/bQ.png";
import bR from "../assets/pieces/bR.png";
import bB from "../assets/pieces/bB.png";
import bN from "../assets/pieces/bN.png";
import bP from "../assets/pieces/bP.png";

interface Props {
  type: PieceType;
  color: Color;
  className?: string;
}

const PIECE_IMAGES: Record<Color, Record<PieceType, string>> = {
  w: { k: wK, q: wQ, r: wR, b: wB, n: wN, p: wP },
  b: { k: bK, q: bQ, r: bR, b: bB, n: bN, p: bP },
};

export default function ChessPiece({ type, color, className = "" }: Props) {
  return (
    <img
      src={PIECE_IMAGES[color][type]}
      alt={`${color === "w" ? "White" : "Black"} ${PIECE_NAMES[type]}`}
      className={className}
      draggable={false}
      style={{ filter: "drop-shadow(0 3px 2px rgba(0,0,0,0.35))" }}
    />
  );
}

export const PIECE_NAMES: Record<PieceType, string> = {
  k: "King",
  q: "Queen",
  r: "Rook",
  b: "Bishop",
  n: "Knight",
  p: "Pawn",
};