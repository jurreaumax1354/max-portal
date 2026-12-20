import { MeshStandardMaterial } from "three";
import type { Surface } from "./presets";

export function surface([color, roughness, metalness]: Surface) {
  return new MeshStandardMaterial({ color, roughness, metalness });
}
