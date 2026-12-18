# NortAI voiceover scripts

Two films, both 1920×1080 at 30 fps. Each scene's start time matches the video, so you can paste a scene's
line into ElevenLabs and drop the audio at that time. The lines are written to be read at a calm pace of
about 150 words a minute.

ElevenLabs settings that suit these scripts: a calm, warm narrator voice (for example "Brian" or "Daniel"),
model Multilingual v2 or newer, stability about 45%, similarity about 75%, style 0–15%, speaker boost on.
Generate the whole film as one take and nudge clips to the times below, or generate scene by scene.

The rendered films already carry a voiceover: one take per film in voice "Valerius" (eleven_v4), saved in
`video/public/voiceover/`. Each scene's line is cut from the take and starts 0.3 s into its scene (see
`VO_LINES` in each film). To use a new take, replace the mp3 and update the line times in `VO_LINES`.

---

## Film 1 · Brand film: "Don't trade blind" (about 1:13)

| # | Starts | Scene | Voiceover |
|---|---|---|---|
| 1 | 0:00 | The gap | A tokenized stock should track the real share. On Solana, it doesn't always. |
| 2 | 0:06 | Why it drifts | Stock tokens trade all weekend, in pools that can be thin. The real market closes. Prices drift. And an agent trading blind can't tell. |
| 3 | 0:17 | Meet NortAI | Meet NortAI: a council of agents that checks every stock token against the real stock. |
| 4 | 0:24 | The council | Price checks the quote is fresh. Peg checks the gap to one share. Liquidity checks the pools can take your trade. Market checks the session. And nortAI turns it all into one plain verdict. |
| 5 | 0:38 | The verdict | One token at a time. One clear answer. |
| 6 | 0:43 | The guardrail | Before an agent trades, it asks the council. Ten thousand dollars of Marvell? Its pools hold three thousand. The price would move eighty-six percent. Blocked. |
| 7 | 0:55 | The proof | Every answer is hashed, chained and signed, then anchored on Solana. Anyone can re-run the agents and get the same result. |
| 8 | 1:04 | Close | NortAI. Don't trade blind. Ask the council. |

Full text for one take:

> A tokenized stock should track the real share. On Solana, it doesn't always.
> Stock tokens trade all weekend, in pools that can be thin. The real market closes. Prices drift. And an agent trading blind can't tell.
> Meet NortAI: a council of agents that checks every stock token against the real stock.
> Price checks the quote is fresh. Peg checks the gap to one share. Liquidity checks the pools can take your trade. Market checks the session. And nortAI turns it all into one plain verdict.
> One token at a time. One clear answer.
> Before an agent trades, it asks the council. Ten thousand dollars of Marvell? Its pools hold three thousand. The price would move eighty-six percent. Blocked.
> Every answer is hashed, chained and signed, then anchored on Solana. Anyone can re-run the agents and get the same result.
> NortAI. Don't trade blind. Ask the council.

---

## Film 2 · Product demo (about 1:54)

| # | Starts | Scene | Voiceover |
|---|---|---|---|
| 1 | 0:00 | Open | This is NortAI, a council of agents for stock tokens on Solana, running on live CoinGecko data. |
| 2 | 0:08 | Pick tokens | Over a hundred stock tokens are live on Solana right now. Search any of them and add it to the council's run. Here, Coinbase joins NVIDIA, Tesla, Apple and Marvell. |
| 3 | 0:19 | The verdicts | For each token, four agents report: how fresh the price is, the gap to one real share, how deep the pools are, and whether the market is open. nortAI turns that into one verdict. NVIDIA checks out. Marvell fails: three thousand dollars in its pools. |
| 4 | 0:38 | The agents | Each agent is a small, fixed set of rules. Same inputs, same finding, every time. No black box. |
| 5 | 0:46 | The guardrail | Now the part built for agents. A trading agent wants to buy a thousand dollars of NVIDIA. The council checks the token fresh, and gets the price impact for that exact size: under a tenth of a percent. Allowed. |
| 6 | 1:02 | The block | Now ten thousand dollars of Marvell. The price would move eighty-six percent. Blocked, with the reasons, before any money moves. |
| 7 | 1:14 | Verify | Every answer is sealed in a signed record. Press verify, and nortAI re-checks every hash and the signature, then re-runs the agents and the guardrail itself. Thirteen checks pass. |
| 8 | 1:28 | Anchored on Solana | The record's head hash is written to Solana in a memo transaction, so the history can't be quietly rewritten. |
| 9 | 1:38 | For agents | Any agent can call it: one request to check-trade, or the check-trade tool over MCP. |
| 10 | 1:46 | Close | NortAI. Verifiable agents for the long tail. Don't trade blind. |

Full text for one take:

> This is NortAI, a council of agents for stock tokens on Solana, running on live CoinGecko data.
> Over a hundred stock tokens are live on Solana right now. Search any of them and add it to the council's run. Here, Coinbase joins NVIDIA, Tesla, Apple and Marvell.
> For each token, four agents report: how fresh the price is, the gap to one real share, how deep the pools are, and whether the market is open. nortAI turns that into one verdict. NVIDIA checks out. Marvell fails: three thousand dollars in its pools.
> Each agent is a small, fixed set of rules. Same inputs, same finding, every time. No black box.
> Now the part built for agents. A trading agent wants to buy a thousand dollars of NVIDIA. The council checks the token fresh, and gets the price impact for that exact size: under a tenth of a percent. Allowed.
> Now ten thousand dollars of Marvell. The price would move eighty-six percent. Blocked, with the reasons, before any money moves.
> Every answer is sealed in a signed record. Press verify, and nortAI re-checks every hash and the signature, then re-runs the agents and the guardrail itself. Thirteen checks pass.
> The record's head hash is written to Solana in a memo transaction, so the history can't be quietly rewritten.
> Any agent can call it: one request to check-trade, or the check-trade tool over MCP.
> NortAI. Verifiable agents for the long tail. Don't trade blind.

---

## About the numbers

Pool depth, volume, prices and the price impacts come from CoinGecko on 15 December 2026 (NVDAx: $3.3M in
pools; MRVLx: $3k in pools, so a $10k buy moves the price about 86%). The peg and market results for NVIDIA
are shown as the live site reports them during US market hours; re-record or adjust them if the numbers on
your live site differ on the day you submit.
