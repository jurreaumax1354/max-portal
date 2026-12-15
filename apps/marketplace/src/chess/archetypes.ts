export const archetypes = [
  ["Drunkin Tiger", "Short diagonal entries and abrupt central strikes", "Contests squares immediately; sharp swings", "Initiative through contact; exposed after premature exchanges", "Striker becomes a defender", "Compare central captures with the pressure sustained after the exchanges."],
  ["Proud Monkey", "Knight jumps and repeated pivots", "Redistributes threats in bursts", "Flexible forks; repeated moves can lose time", "Jumper becomes an outpost guard", "Track repeated knight moves and whether their destinations remain supported."],
  ["Iron Elephant", "Long files and connected ranks", "Accumulates gradually, then concentrates", "Heavy-piece coordination; can be slow to redeploy", "File guard becomes an invader", "Look for doubled rooks and a persistent entry square."],
  ["Glass Falcon", "Open diagonals and distant crossings", "Rapid long-range swings", "Tactical reach; a blocked diagonal can cut it off", "Attacker becomes a pinned piece", "Compare diagonal coverage before and after a blocker arrives."],
  ["Serpent River", "Pawn chains and staggered lateral turns", "Builds flank pressure in stages", "Restricts space; undermined bases can reverse gains", "Anchor becomes a passed pawn", "Compare chain structure and flank control before and after a break."],
  ["Blazing Stallion", "Forward knight jumps into contested zones", "High short-term concentration", "Creates tempo with threats; risks a stranded knight", "Raider becomes a blockader", "Track checks, forks and legal retreats after each jump."],
  ["Shadow Panther", "Quiet turns into diagonals behind cover", "Low visible change before a sudden reveal", "Discovered threats; may stall without a break", "Hidden supporter becomes the lead threat", "Find a move that uncovers a line and measure the new coverage."],
  ["Stone Tortoise", "Compact adjacent squares around defenders", "Steady local control", "Resilient shelter; can concede open space", "Shield becomes a counterattacker", "Compare king-ring pressure and legal replies before and after escape."],
  ["Thunder Rhino", "Straight files opened by pawn breaks", "Sharp concentration at first contact", "Forces exchanges; can overextend", "Battering pawn opens a rook lane", "Check that the opened file remains usable after the exchanges."],
  ["Wind Sparrow", "Short pivots across both wings", "Small distributed changes", "Fast redeployment; pressure can lack follow-through", "Scout becomes a supporting piece", "Check for meaningful threat changes after each pivot."],
  ["Night Wolf", "Coordinated attacks on nearby squares", "Builds tension around constrained pieces", "Supports coordinated threats; isolated attackers lose reach", "Hunter becomes a protective escort", "Look for multiple threats backed by different pieces."],
  ["Golden Dragon", "Long diagonals converging with open files", "Wide control that can suddenly concentrate", "Coordinates a conversion; vulnerable before lines connect", "Wide defender becomes a finishing attacker", "Follow sustained control and a concrete conversion sequence."],
] as const;

// Challenge each editorial interpretation with a concrete alternative explanation.
export const challenges = {
  "Drunkin Tiger": "Was the central capture a forced recapture? Compare the next reply with a quiet developing move.",
  "Proud Monkey": "Was the knight escaping an attack? Compare a retreat with developing a different piece.",
  "Iron Elephant": "Do pawns still block the file? Look for a move that opens an entry square instead.",
  "Glass Falcon": "Could a blocker cut the diagonal? Trace the path and check for an alternative line.",
  "Serpent River": "Does the supporting pawn become a target? Compare moving the base of the chain.",
  "Blazing Stallion": "Could the knight be trapped? Locate a safe retreat before choosing the jump.",
  "Shadow Panther": "Does the quiet move really uncover a threat? Compare the occupied targets before and after.",
  "Stone Tortoise": "Was the reduction forced by check? Look for a reply that also develops a piece.",
  "Thunder Rhino": "Does a pawn still close the file after the exchange? Compare a push with the capture.",
  "Wind Sparrow": "Did the pivot change a target? Try a move that transfers play to the other wing.",
  "Night Wolf": "Could a single reply break the coordination? Inspect the defenders of the shared target.",
  "Golden Dragon": "Can the opponent block the check and gain time? Compare a quieter way to keep pressure.",
} satisfies Record<(typeof archetypes)[number][0], string>;
