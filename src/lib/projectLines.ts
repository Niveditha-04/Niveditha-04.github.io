// One-line markup for the four featured projects, reused by the home page
// preview and the full /projects page so it is never written twice.
// **title** renders mild and black, __result__ renders bold and grey, the
// same convention as the paper lines (see paperLine in richtext.ts).
export const projectLines: Record<string, string> = {
  lendsight:
    "**LendSight** predicts which loans will not be paid back, tested once on __282,787 real loans__ it never saw, and runs as a tested API with drift monitoring.",
  fraudgraph:
    "**FraudGraph** finds fraud in Bitcoin data using a graph neural network, which beats tree models on wallets but not on transactions.",
  ticketgraph:
    "**TicketGraph** answers company questions using a knowledge graph and past support tickets, and finds the right evidence for __23 of 23__ questions compared to 5 for flat text search.",
  "multimodal-ad-quality-scorer":
    "**Multimodal AdScorer** checks if an ad breaks policy by reading its image and text together, and reaches __89.6% accuracy__ compared to 75% for hand-written rules.",
};
