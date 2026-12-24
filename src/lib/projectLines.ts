// One-line markup for the four featured projects, reused by the home page
// preview and the full /projects page so it is never written twice.
// **title** renders mild and black, __result__ renders bold and grey, the
// same convention as the paper lines (see paperLine in richtext.ts).
export const projectLines: Record<string, string> = {
  lendsight:
    "**LendSight** expected to earn $276.2M from its loans, actually earned __$231.6M__, and breaks down why the two numbers don't match.",
  fraudgraph:
    "**FraudGraph** compares graph neural networks with tree models on Bitcoin fraud, and finds that the winner depends on the data.",
  ticketgraph:
    "**TicketGraph** combines a knowledge graph with ticket search to pull the right evidence for __all 23 test questions__.",
  "multimodal-ad-quality-scorer":
    "**Multimodal AdScorer** looks at an ad's image and text together to catch contradictions that simple rules miss completely.",
};
