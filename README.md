# Ore Vault

A 5 × 3 virtual-credit slot prototype with TypeScript rules and PixiJS reels. Open `index.html` in a modern browser and press **Spin**. It includes the art and scripts for offline play.

The reels use synthesized sound effects that start with the first spin or sample replay. Use **Sound on** to mute them.

At normal speed, landing two C4s lights the next reel in amber. The remaining reels slow down until a third C4 lands or the last reel stops. Choose **Quick spins** beside Sound for shorter stops and a faster vault reveal. Try **Samples → Vault blast** at both speeds to see the same grid and payout.

Each session starts with 1,000 demo credits. Choose a bet of 1, 2, 5, 10, 25, 50, or 100 credits. **Spin** deducts the bet immediately, credits any cluster wins when the reels settle, and adds the bonus award when the vault opens. If the selected bet exceeds the balance, choose a lower one. When the balance drops below one credit, **Reset credits** starts a fresh balance.

## Cluster rules

Open **Menu** for the rules, symbol key, and paytable. Draw one symbol independently for each of the 15 cells. Find connected groups of matching symbols anywhere on the board. Symbols connect through shared sides. A complete group of at least five pays once. Disconnected groups earn separate awards. The paying groups are outlined when the reels settle.

| Symbol | Draw weight | First five at 1 credit | Each extra in that cluster |
|---|---:|---:|---:|
| Silver coin | 37% | 1.1 credits | +0.1 credits |
| Gold stack | 36% | 1.4 credits | +0.4 credits |
| Diamond | 23% | 2 credits | +1.2 credits |
| C4 | 4% | Vault trigger | — |

Multiply each award in the table by the selected bet. For example, six diamonds pay (2 + 1.2) × 5 = 16 credits at a five-credit bet. Add the cluster awards and any vault award, then deduct the bet to get the net result.

## Vault blast

Three or more C4 symbols anywhere on the settled board open the vault once. Each silver coin or gold stack sharing a side with at least one C4 pays once, even if it touches several. The opening adds 1× bet, each silver adds 0.5×, and each gold adds 1×. Normal cluster awards are settled first and a cell can contribute a cluster award and a collection award on the same spin.

The current probabilities and payouts give **94.96% theoretical RTP**, a **50.72% hit rate**, and a **2.03% bonus frequency**. A larger bet scales all awards.

## Worked spins

Open **Samples** to replay the grids and **Breakdown** to inspect the award at your selected bet. Sample awards are practice values. S is a silver coin, A is a stack of three gold bars, D is a diamond, and C is C4. Each stack occupies one cell.

**Two clusters.** Five silver coins connect on the left and five diamonds connect in the middle. At a one-credit bet they pay 1.1 and 2, for 3.1 gross and +2.1 net. At a five-credit bet they pay 5.5 and 10, for 15.5 gross and +10.5 net.

    S  S  D  A  A
    S  D  D  A  S
    S  S  D  D  A

**Loss.** Five diamonds appear with diagonal contact only. Every group contains fewer than five cells. The award is zero and net is the negative of the bet.

    S  D  A  S  A
    D  A  D  A  S
    A  D  S  D  A

**Vault blast.** At a one-credit bet, the five silver coins at the upper left pay 1.1. The three C4s open the vault for 1. Two neighboring silver coins add 1 and two neighboring gold stacks add 2. The middle gold and the top-right gold each touch two C4s and earn one collection award apiece. The bonus adds 4, for 5.1 gross and +4.1 net.

    S  S  S  C  A
    S  S  C  A  C
    D  A  D  A  D

## Build and verify

Use Node 22.18+ and pnpm. Run `pnpm install`, `pnpm test`, and `pnpm build` to rebuild the standalone HTML. Run `node simulate.ts 1000000 5` to sample a million five-credit spins and report average payout, RTP, hit rate, and vault bonus frequency. The simulator defaults to a one-credit bet.

**Independent math.** For a symbol with probability p, a specific pattern of k cells out of 15 has probability p^k × (1−p)^(15−k). The test enumerates all 32,768 single-symbol patterns. It uses a separate connected-component algorithm for base awards and counts distinct neighboring cells of each qualifying C4 layout to compute expected bonus awards. Their combined theoretical RTP is 94.957245%. The qualifying patterns have a total probability of 2.0291803%.

**Engineering decision.** The rules and balance store integer tenths of a credit. A payout of 1.2 is stored as 12 units. Multiplying an award by the bet and settling the balance uses exact integer arithmetic. The browser formats those units for display, and the simulator calls the same scorer.

## Vault backdrop

The built-in image generator created the vault and redrew it in pixel art. The build embeds the WebP from `assets/vault.webp` in `index.html` for offline play.

<details>
<summary>Image generation prompt</summary>

```text
Use case: stylized-concept. Asset type: a full-bleed background image behind a responsive pixel-art browser game's interface, for a game named Ore Vault (do NOT render any text). Front-facing view of a massive circular steel vault door in a dark quarry assay vault, style of exceptionally crisp, premium game environment concept art, restrained physically rendered hard surfaces with a slightly stylized industrial design and subtle large-scale pixel-art-compatible texture. A square composition with a centered circular vault door occupying 82% of image width and height, visibly recognizable through the peripheral top, lower and side areas when gameplay UI overlays the very center. The door has a broad multi-layered machined ring, clearly designed oversized radial bolts, a few precisely shaped locking spokes and fine brushed steel; graphic, simple high-impact shapes. Dark desaturated midnight steel and charcoal with small icy cyan light reflections along the door edge. Visibly sculptural worn steel surfaces with enough middle-value dark blue highlights to read on desktop behind interface panels; keep the central face of the door darker and relatively calm. Large straight architectural pilasters, heavy base mounts and a shadowy industrial steel-lined chamber frame the circular silhouette. Brass-toned accents only in a few tiny places, reserve light for steel rim surfaces. The circular vault geometry and dark atmosphere are the stars. Head-on orthogonal camera, level geometry, dramatic crafted moody depth, no floor perspective dominating, perfectly edge-to-edge, no border. No typography, no logos, no gold piles, no crystals, no people, no characters, no interface, no signage, no neon outlines or bright emissive rings.
```

</details>

<details>
<summary>Pixel-art edit prompt</summary>

```text
Edit the reference image into genuinely chunky game pixel art. It is the backdrop for a minimalist browser slot with 22×22 pixel-art sprites. Preserve the front-facing square composition, the centered enormous round vault, the thick bolted ring and three-way lock, full-bleed steel pillars, the dark center, and the existing slate/navy steel palette plus restrained icy blue highlights. Redraw every surface with strong square color clusters and pronounced stair-stepped contours. It should look exactly like detailed SNES-era environment art drawn pixel by pixel on a 150×150 grid and enlarged with nearest-neighbor sampling. At the displayed full image size each original pixel should read like a large hard square about 7–10 displayed pixels wide. The visual change must be unmistakable even at a small mobile size. Use flat areas of a limited color palette, several distinct bands of shade on the rim, and spare block-sized dither. Convert the fine metal scratches, natural gradients, and texture noise into simple flat pixel clusters. Slightly brighter broad edges can outline the curved door. Keep the center dark. Do not include any text, slots, UI, borders, coins, gems, or scenery beyond the same dark vault interior.
```

</details>
