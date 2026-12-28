import paperDetails from "../data/paperDetails.json";
import type { Paper } from "./types";

// The selected papers have their own page, and so does any paper with details.
export function hasOwnPage(paper: Paper): boolean {
  return paper.selected || paper.slug in paperDetails;
}
