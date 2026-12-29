# Generative AI research notes, chapters 1-4

Checked 2026-12-29. Tags such as [vaswani-2017] are ids in `src/data/sources-genai.json`. Paraphrase these notes; don't add claims they don't support.

How to read the labels:
- **[measured]**: we ran GPT-2 small (124M parameters, public weights [gpt2-weights]) for this project and read off the numbers. They are real, but they describe a small 2019 model, not a current assistant. Label them on the page as "GPT-2 small, 2019".
- **[derived]**: arithmetic from cited figures or a formula, checked by script.
- **[illustrative]**: invented inputs, correct arithmetic. Say so on the page.
- **[contested]** / **[uncertain]**: must be worded with that caveat.
- **Untagged analogies and definitions** are explanation, not findings.

---

## 1. next-token: Predicting the next token

**The one idea:** a language model takes all the text so far and gives every token in its vocabulary a probability of coming next. Something picks one, adds it to the text, and the model runs again. A long answer is that small step, repeated.

### Beginner
- The model does not output a word. It outputs a score for every item in a fixed list of text pieces called tokens; the scores become probabilities. [gpt2-2019] [bengio-2003]
- Choosing is a separate step from predicting. The same probabilities can give a cautious or a surprising reply. [holtzman-2020]
- Generation is a loop: each new token depends on the ones already produced, so text comes out one token at a time. [pope-2022]
- The idea predates chatbots. In 2003 Bengio and colleagues trained a neural network to predict the next word from the previous ones, sharing what it learned between similar words. [bengio-2003]
- **Analogy: phone autocomplete with a much longer memory.** It works for the loop: suggest, choose, repeat. **Where it breaks:** "autocomplete" suggests shallow lookup of common phrases. Predicting well can require much more. Anthropic traced a Claude model writing rhyming couplets and found it had candidate rhyme words active before it began the line, then wrote towards them. [anthropic-tracing-2025]

### Builder
- Input is read in a "prefill" pass that handles the prompt's tokens together. Output is "decode", one step per token, each depending on the last. That is why the first token and the following tokens have separate latencies. [pope-2022]
- The model only sees what fits in its context window. GPT-2's was 1,024 tokens [gpt2-2019]; GPT-3's was 2,048 [gpt3-2020]; Llama 3 went up to 128K [llama3-2024]. Several 2026 models list about one million [azure-reasoning]. Don't build copy around a "largest" figure; it dates quickly.
- **Giving examples in the prompt steers behaviour without changing the model.** GPT-3 was tested this way, with no weight updates at all. [gpt3-2020]
- **Temperature 0 does not guarantee identical output.** In one test, 1,000 temperature-0 runs of the same prompt gave 80 different completions. The main cause was that server load changes batch size, and batch size slightly changes the arithmetic. With batch-invariant kernels all 1,000 matched. [thinkingmachines-2025]
- Reasoning models generate tokens you may not see before the visible answer. They count as output and are billed. [openai-tokens]
- Speculative decoding speeds up the loop: a small model drafts several tokens and the large one checks them in parallel. It gave 2-3x on T5-XXL without changing the output distribution. [leviathan-2023]

### Deep dive
- The probability of a sequence factorises exactly (chain rule): P(x1..xn) = product over t of P(xt | x1..x(t-1)). The model learns the conditional terms. [bengio-2003]
- Last step for GPT-2 small: final hidden vector h (768 numbers) times the token matrix gives 50,257 logits; softmax turns them into probabilities: p_i = exp(z_i) / sum_j exp(z_j). The token matrix is the same one used to embed the input (weight tying). [measured: shapes from gpt2-weights]; softmax and the shared matrix as in [vaswani-2017]
- Only differences between logits matter: adding a constant to all of them leaves the softmax unchanged. GPT-2's raw logits below are near -90; that is normal. [measured]
- Probabilities from logits: a gap of d gives a ratio of e^d. "cup" -90.35 against "mug" -91.53 is a gap of 1.18, ratio about 3.2, matching 16.4% / 5.1%. [measured]

### Worked example for the scene [measured]
Prompt: `She poured the coffee into the` (6 tokens). GPT-2 small's top 8:

| token | logit | probability |
|---|---|---|
| ` cup` | -90.35 | 16.4% |
| ` mug` | -91.53 | 5.1% |
| ` glass` | -91.54 | 5.0% |
| ` bowl` | -91.68 | 4.4% |
| ` coffee` | -92.09 | 2.9% |
| ` pot` | -92.20 | 2.6% |
| ` kettle` | -93.09 | 1.1% |
| ` pan` | -93.12 | 1.0% |

The eight together hold 38.4%. The remaining 61.6% is spread over 50,249 other tokens; everything outside the top 100 still holds 32.3%. Good visual: a few tall bars and a very long low tail.

Loop, always taking the top choice (greedy):
1. `...into the` → ` cup` 16.4%
2. `...the cup` → `,` 24.3%; next ` and` 22.7%, `.` 11.8%, `board` 9.7% (as in "cupboard")
3. `...cup,` → ` and` 17.0%
4. `...cup, and` → ` then` 6.8%
5. `...and then` → ` sat` 3.2%

It finishes: "She poured the coffee into the cup, and then sat down on the couch."

Contrast: `To be or not to` → ` be` 95.8%. `Once upon a` → ` time` 17.7%. `The capital of France is` → ` the` 8.5%, ` now` 4.8%, ` a` 4.6%, ` France` 3.2%, ` Paris` 3.2%. That last one is useful: "the" is a perfectly good continuation. Likely text and the answer to a question are different targets.

### Misconceptions
- "It looks up answers in a database." It computes the next-token distribution from fixed learned weights and the current context. Search and documents are added around it. (Chapter 6 covers that.)
- "The most probable token is the best choice." Always maximising probability tends to give bland, repetitive long text. [holtzman-2020]
- "One token at a time means it cannot plan." The rhyme study is evidence against that. [anthropic-tracing-2025]
- "The probability is how true it is." It is how likely that token is as a continuation. See the France example.

### Uncertain or contested
- How far "planning" generalises: the tracing authors say their method captures only a fraction of the computation, and some of what they see may be an artefact of the tools. [anthropic-tracing-2025]
- Whether next-token prediction amounts to "understanding" is a debate over definitions. Don't settle it on the page.
- Left-to-right generation describes the GPT family covered here. Avoid "all language models"; BERT, for instance, fills in masked words using both sides. [devlin-2019]

---

## 2. tokens-embeddings: Tokens and embeddings

**The one idea:** text is cut into pieces, each piece gets an ID, and each ID selects a list of learned numbers. Training places pieces used in similar ways near each other, so distance starts to carry meaning.

### Beginner
- A token can be a word, part of a word, punctuation or a single character. For English, a rough guide is 4 characters or three-quarters of a word per token. [openai-tokens]
- The ID is only a label. In GPT-2 ` cat` is 3797 and ` dog` is 3290; the closeness of those numbers means nothing. [measured]
- An embedding is a point with hundreds or thousands of coordinates. GPT-2 small uses 768. [gpt2-2019]
- Nobody writes the coordinates in. They are learned: Bengio's 2003 example is that having seen "The cat is walking in the bedroom" should help with "A dog was running in a room". [bengio-2003]
- **Analogy: a map of a city, where similar shops cluster in the same district.** **Where it breaks:** a map has two dimensions with fixed meanings such as north and east. An embedding has hundreds, usually with no readable name for each, and any 3D picture is a flattened shadow. Our own projection below keeps only 38% of the variation in a hand-picked set of words. [measured]

### Builder
- Cost and context limits are counted in tokens. 1,000 English words is about 1,333 tokens by the rule of thumb [derived from openai-tokens]. Use the model's own tokenizer for a real count.
- A leading space and capitals change tokens [openai-tokens]. GPT-2: `strawberry` is `st|raw|berry` (301, 1831, 8396), but ` strawberry` is one token, 41236. [measured]
- Languages are not charged evenly. The same text can differ by up to 15x in token length between languages in some tokenizers, affecting cost, latency and usable context. [petrov-2023]
- Token boundaries affect arithmetic. GPT-3.5 and GPT-4 had tokens for 1-, 2- and 3-digit numbers; grouping digits from the right (as commas do) much improved results in that study. [singh-2024] This is about those models; don't generalise to all.
- Special tokens such as `<|endoftext|>` are control markers. Treat encoding them from user input as a security matter. [karpathy-minbpe]
- Vocabulary sizes: GPT-2 50,257 [gpt2-2019]; Llama 3 128K, made of 100K tokens from tiktoken plus 28K for non-English languages [llama3-2024].

### Deep dive
- **Byte pair encoding (BPE), training:** start with single characters, count adjacent pairs, merge the most frequent pair into a new symbol, repeat. Final vocabulary = starting symbols + number of merges. Adapted from a 1994 compression method. [sennrich-2016]
- Sennrich's own example: from {low, lowest, newer, wider}, with `·` marking word end, the learned merges are `r ·`→`r·`, `l o`→`lo`, `lo w`→`low`, `e r·`→`er·`. [sennrich-2016]
- GPT-2 runs BPE on bytes, so any Unicode string can be encoded without an "unknown" token. [gpt2-2019] Vocabulary: 256 bytes + 50,000 merges + 1 end-of-text = 50,257. [derived; merges file checked in gpt2-weights]
- **Lookup:** embedding matrix E has shape V x d. For GPT-2 small, 50,257 x 768 = 38,597,376 numbers, about 31% of its 124,439,808 parameters. [measured] Input of n tokens becomes n x d.
- **Cosine similarity** = (a·b) / (|a||b|). It compares direction and ignores length. 1 means same direction.
- word2vec (2013) learned vectors from 1.6 billion words by predicting nearby words. [mikolov-2013a] It popularised analogies: king - man + woman is near queen. [mikolov-2013a]
- **The catch:** standard code refuses to return the input words. Allow them, and analogy scores fall sharply. [nissim-2020] We saw it in GPT-2: king - man + woman gives ` king` 0.776 first, ` queen` 0.709 second. [measured]
- **Static versus contextual:** the lookup vector for "bank" is the same everywhere; later layers change it. On average under 5% of the variance in a word's contextual vectors in ELMo, BERT and GPT-2 could be explained by one static vector. [ethayarajh-2019]
- Vector spaces can be lopsided: contextual vectors in those models sit in a narrow cone, so unrelated words still have positive cosine. [ethayarajh-2019] In GPT-2 small's embedding table random pairs average 0.27. [measured] Read similarity relative to that baseline, never as a percentage of shared meaning.
- In toy models, networks can store more features than they have dimensions by using nearly orthogonal directions ("superposition"). [elhage-2022]

### Worked example for the scene
**A. Splitting [measured, GPT-2]:** `The robot picked up the strawberry.` → `The`464 ` robot`9379 ` picked`6497 ` up`510 ` the`262 ` strawberry`41236 `.`13.

`unbelievable` (no leading space) merges in this order: le, ab, un, el, ie, able, bel, iev → final `un|bel|iev|able` = 403, 6667, 11203, 540. Note `bel|iev` is not a meaningful division. With a leading space, ` unbelievable` is a single token, 24479.

`你好` takes 4 tokens for 2 characters; `Hello` takes 1.

**B. Real positions [measured]:** GPT-2 small token embeddings, length-normalised, centred, first 3 principal components. Keeps 38% of the variance of the 17 words used (16 below plus `bread`). Multiply by a constant for display; don't move points to look tidier.

| word | x | y | z |
|---|---|---|---|
| cat | -0.203 | 0.107 | 0.425 |
| dog | -0.321 | 0.226 | 0.373 |
| kitten | -0.329 | -0.013 | 0.341 |
| puppy | -0.370 | 0.077 | 0.307 |
| car | 0.052 | 0.395 | -0.026 |
| truck | 0.055 | 0.346 | -0.198 |
| bus | 0.123 | 0.381 | -0.303 |
| bicycle | 0.029 | 0.356 | -0.118 |
| king | -0.219 | -0.543 | -0.229 |
| queen | -0.201 | -0.497 | -0.166 |
| prince | -0.171 | -0.476 | -0.086 |
| Paris | 0.571 | -0.186 | 0.216 |
| London | 0.562 | -0.220 | 0.305 |
| Berlin | 0.562 | -0.081 | 0.098 |
| apple | -0.117 | -0.007 | -0.239 |
| banana | -0.072 | 0.086 | -0.355 |

`bread` sits at 0.049, 0.048, -0.347; showing it is optional.

Full-dimension cosines: cat-dog 0.55, cat-kitten 0.50, car-truck 0.54, king-queen 0.66, Paris-France 0.63, cat-truck 0.27, dog-Paris 0.21. Random pair baseline 0.27.

**C. "bank" changes with context [measured]:** cosine between the vectors for ` bank` in "He fished from the muddy river bank" and "He asked for a loan from the bank":

| after block | river vs loan | river vs other river sentence | loan vs deposit |
|---|---|---|---|
| 0 (input) | 1.000 | 1.000 | 0.993 |
| 3 | 0.867 | 0.989 | 0.979 |
| 6 | 0.776 | 0.984 | 0.951 |
| 9 | 0.764 | 0.960 | 0.941 |

The other sentences: "They walked along the grassy river bank", "She deposited cash at the bank". Block 0 includes a position vector, which causes the 0.993. This leads into chapter 3.

### Misconceptions
- "Tokens are words" or "syllables". They come from frequency, not grammar.
- "Each dimension means something, like royalty." Usually no single coordinate has a clean label; one neuron can carry several unrelated features. [elhage-2022]
- "king - man + woman equals queen." Queen is near the result, usually after the inputs are excluded. [nissim-2020]
- "Models can't spell because they are unintelligent." The model receives IDs for chunks, not letters. That makes letter tasks awkward; it does not make them impossible.

### Uncertain or contested
- Using analogies to expose bias is delicate: the exclusion rule can manufacture striking answers. The same authors stress that bias in embeddings is real. [nissim-2020]
- Superposition is demonstrated in toy models; how fully it explains large ones is open. [elhage-2022]

---

## 3. attention: Attention and transformers

**The one idea:** attention lets each token collect information from other tokens, weighted by relevance. Stack that many times and each token's vector comes to describe the word *in this sentence*.

### Beginner
- In "The animal didn't cross the street because it was too tired", "it" needs help. Attention lets the vector for "it" draw on "animal". [alammar-2018]
- Each token produces three vectors: a **query** (what I am looking for), a **key** (what I offer to be matched on) and a **value** (what I pass on). Queries are compared with keys; the scores decide how much of each value is mixed in. [vaswani-2017] The parenthetical readings are the usual teaching gloss.
- A **head** is one such set of comparisons. Many run side by side, and can attend to different things. [vaswani-2017]
- A **transformer block** is attention (tokens exchange information) then a feed-forward network (each token is processed alone). Blocks are stacked. [vaswani-2017]
- **Analogy: a room of people with name badges.** You have a question (query), scan the badges (keys), and listen mostly to those who match (values). **Where it breaks:** you don't pick one person, you hear a weighted blend of everybody; every token asks at once; and no one is reading words, only comparing learned vectors.

### Builder
- **Cost grows with the square of length.** Attention's time and memory are quadratic in sequence length [dao-2022]: twice the tokens is about four times the pairwise comparisons [derived]. FlashAttention avoids storing the full matrix and is still exact. [dao-2022]
- **KV cache:** keys and values of earlier tokens don't change, so they are kept rather than recomputed. [pope-2022] They take memory: 800 KB per token for OPT-13B, up to 1.6 GB for one 2,048-token request. [kwon-2023]
- **Prompt caching** sells the same idea across requests. It needs an exactly matching prefix, so put stable content first and changing content last. On Claude, cache reads cost a tenth of the base input price or less, depending on the model (Dec 2026). [anthropic-caching]
- **A long context is not evenly used.** Models tested in 2023 did best with relevant facts at the beginning or end and worse in the middle. [liu-2023] Those are old models; present it as something to test, not a law.
- **Mixture of experts (MoE):** a router sends each token to a few of many feed-forward "experts". Mixtral picks 2 of 8 per layer: 47B parameters, 13B active per token. [mixtral-2024] DeepSeek-V3: 671B total, 37B active. [deepseek-v3] All weights must still be available, so it saves computation more than memory.

### Deep dive
- **Formula:** Attention(Q,K,V) = softmax(QKᵀ / √d_k) V. [vaswani-2017]
- **Shapes, one head, n tokens:** X is n x d_model; W_Q, W_K are d_model x d_k; W_V is d_model x d_v. Q, K are n x d_k; QKᵀ is n x n; output n x d_v. Rows sum to 1. The h outputs are concatenated and multiplied by W_O, back to n x d_model. [vaswani-2017]
- **Original base model:** 6 encoder + 6 decoder layers, d_model 512, 8 heads of 64, feed-forward width 2,048. [vaswani-2017] **GPT-2 small:** 12 layers, d_model 768 [gpt2-2019], 12 heads of 64. **GPT-3:** 96 layers, d_model 12,288, 96 heads of 128. [gpt3-2020]
- **Why √d_k:** if components are independent with mean 0 and variance 1, a dot product has variance d_k. Large scores push softmax to extremes, where gradients vanish. [vaswani-2017] Simulated with 8 random keys: at d_k = 1,024 the biggest weight averages 0.97 unscaled and 0.36 scaled. [derived, simulation]
- **Causal mask:** scores for later positions are set to -∞ before softmax, so a token sees only itself and earlier ones. [vaswani-2017] Without it, training could copy the answer.
- **Residuals:** each sub-layer adds to its input, x + f(x). The original normalised after adding [vaswani-2017]; GPT-2 moved it before the sub-layer [gpt2-2019], which eases training and can remove the need for learning-rate warm-up [xiong-2020].
- **Position:** the attention formula alone has no sense of order. The 2017 paper added sinusoidal vectors [vaswani-2017]; RoPE rotates queries and keys so scores depend on relative position [su-2021]; Llama 3 uses it [llama3-2024].
- **Grouped-query attention:** several query heads share one key/value head, shrinking the cache for near-equal quality. [ainslie-2023] Llama 3 405B: 128 query heads, 8 key/value heads [llama3-2024], so 16x fewer cached numbers [derived].
- **Cache per token** = 2 x layers x KV heads x head size x bytes. OPT-13B: 2 x 40 x 5,120 x 2 bytes = 819,200. [kwon-2023] GPT-2 small at 16-bit: 2 x 12 x 768 x 2 = 36,864 bytes. [derived]
- **Induction heads** find an earlier copy of the current token and predict what followed it: [A][B]...[A] → [B]. They appear abruptly in training, together with in-context learning. [olsson-2022]

### Worked example for the scene
**A. Hand-sized [illustrative inputs, exact arithmetic]:** tokens animal, street, it; d_k = 2.

- q(it) = [2, 1]; keys: animal [2, 1], street [0, 2], it [1, 0]
- dot products: 5, 2, 2
- divide by √2: 3.536, 1.414, 1.414
- softmax: **0.807, 0.097, 0.097** (rounded, sums to 1)
- values: animal [4, 0], street [0, 4], it [1, 1]
- output: [3.323, 0.483], pulled towards "animal"
- "it" is last, so the mask hides nothing here. For "street" (q = [0, 1]) the mask hides "it": weights 0.33, 0.67, 0.

**B. A real head [measured]:** GPT-2 small, layer 4, head 3 (counting from 0), row for ` it`:

| The | animal | didn | 't | cross | the | street | because | it |
|---|---|---|---|---|---|---|---|---|
| .085 | **.846** | .019 | .003 | .010 | .005 | .004 | .011 | .017 |

` was`, ` too`, ` tired` are masked: exactly 0. Another head in the same model (layer 5, head 10) spreads out: animal .413, cross .225, didn .129, The .098. We chose head 4.3 because it shows the link clearly; it is not "the pronoun head". In the same head most rows favour "The" or "animal", and in "The trophy didn't fit in the suitcase because it was too big" it splits: The .353, suitcase .265, trophy .263. Show it as one of 144 heads (12 x 12).

### Misconceptions
- "Attention weights explain the answer." They show where one head took information from. Jain and Wallace found very different weights could give the same prediction. [jain-2019]
- "Attention is the whole model." In GPT-2 small the feed-forward layers hold 56.7M parameters, against 28.4M in attention. [derived]
- "Transformers read left to right." During prefill all positions are processed in parallel [pope-2022]; the mask enforces order.
- "Each head has a neat job." Some do (induction heads); many don't have a known one.

### Uncertain or contested
- **Attention as explanation [contested]:** Wiegreffe and Pinter replied that it depends on the definition of explanation, and that the earlier result does not rule attention out. [wiegreffe-2019] Present both.
- **Induction heads and in-context learning [uncertain]:** causal evidence in small attention-only models, correlational in larger ones. [olsson-2022]

---

## 4. training: Training, sampling and hallucination

**The one idea:** training rewards likely text, not true text. A model learns a great deal that is true because true things are often written down, but nothing in the basic objective makes it stop when it doesn't know.

### Beginner
- **Pretraining:** hide the next token, predict it, measure how wrong it was, nudge the weights, repeat. GPT-3 saw 300 billion tokens [gpt3-2020]; Llama 3 405B 15.6 trillion [llama3-2024].
- **Post-training** turns a text continuer into an assistant. InstructGPT used (1) examples written by people, (2) people's rankings of answers to train a reward model, (3) reinforcement learning towards higher reward. [ouyang-2022]
- **It matters more than size, for following instructions:** people preferred the 1.3B InstructGPT to the 175B GPT-3. [ouyang-2022]
- **Sampling** is how a token is picked. Low temperature favours the front-runner; high temperature gives outsiders a chance. [holtzman-2020]
- **Hallucination:** a plausible, false statement. [openai-hallucinate-2025]
- **Analogy: a student in an exam with no penalty for wrong answers.** Leaving a blank scores zero, so guessing always pays. [kalai-2025] **Where it breaks:** a student usually knows they are bluffing. The model has no dependable inner alarm, and "bluffing" implies intent.

### Builder
- **Sampling controls.** Temperature reshapes the distribution; top-p (nucleus) keeps the smallest set of tokens whose probabilities reach p, then samples from it. [holtzman-2020]
- **These controls are not universal (Dec 2026).** Anthropic removed `temperature`, `top_p` and `top_k` in API version 2026-10-21; earlier versions reject non-default values on Claude 4.7 and later. [anthropic-deprecations] Azure lists them as unsupported on most OpenAI reasoning models; its feature table shows them supported on GPT-6 models, though its prose names only GPT-6 Astra, so don't get more specific. [azure-reasoning] Copy: "check your model's docs; many now set this for you." Open-weight models run locally still expose them.
- **Lower temperature is not a truth setting.** It makes the favourite more frequent, including when the favourite is wrong. [derived from the formula]
- **Reduce hallucination:** permit "I don't know"; score confident errors worse than abstaining [kalai-2025]; supply sources and check them. Retrieval helps but the same scoring pressure still rewards guessing when search finds nothing. [kalai-2025]
- **Accuracy alone hides the problem.** On SimpleQA, OpenAI reported gpt-5-thinking-mini at 22% right, 26% wrong, 52% abstained; o4-mini at 24% right, 75% wrong, 1% abstained. [openai-hallucinate-2025] The slightly more "accurate" model was wrong almost three times as often.
- **LoRA** fine-tunes by freezing the weights and training small add-on matrices. On GPT-3 it cut trainable parameters by up to 10,000x and memory by 3x, and can be merged for no added latency. [hu-2021]
- **Post-training is cheap relative to pretraining:** InstructGPT 175B took 60 petaflop/s-days against 3,640 for GPT-3. [ouyang-2022] That was 2022; reasoning training has changed the balance, so don't present the ratio as current.
- **DeepSeek-V3's** often-quoted $5.576M is 2.788M GPU hours at an assumed $2, for the official run only. [deepseek-v3] Never say "it cost $5.6M to build".

### Deep dive
- **Loss:** cross-entropy, L = -ln p(correct token), averaged over positions. Gradient on the logits: p - y, where y is 1 for the correct token and 0 elsewhere. [derived, standard calculus] Uniform guessing over 50,257 tokens gives ln 50,257 = 10.82.
- **Scaling laws:** loss falls as a power law in parameters, data and compute; Kaplan fitted L(N) ∝ N^-0.076. [kaplan-2020] Training compute is about 6 x parameters x tokens [kaplan-2020]: GPT-3 = 6 x 175e9 x 300e9 = 3.15e23 operations [derived], against 3.14e23 reported [gpt3-2020].
- **Chinchilla:** at a fixed budget, scale parameters and tokens equally. A 70B model on 1.4T tokens beat 280B Gopher at equal compute. [hoffmann-2022] That is 20 tokens per parameter; GPT-3 had 1.7. [derived] It optimises training cost only: Llama 3's smaller models were deliberately trained far past it, because they are cheaper to run. [llama3-2024]
- **Temperature:** p_i = exp(z_i/T) / sum_j exp(z_j/T). [holtzman-2020] T→0 approaches greedy; T = 0 is a special case, since the formula would divide by zero.
- **RLHF objective:** reward minus β x KL divergence from the supervised model, to stop over-optimising an imperfect reward. [ouyang-2022]
- **DPO** reaches the same objective from preference pairs directly, with no separate reward model or RL loop. [rafailov-2023]
- **LoRA maths:** W = W0 + BA, B is d x r, A is r x k, r much smaller. B starts at zero, so training begins from the original model. [hu-2021] For a 4,096 x 4,096 matrix at r = 8: 65,536 numbers instead of 16.8M, 0.39%. [derived]
- **Reasoning models:** chain-of-thought prompting showed that worked steps improve large models. [wei-2022] DeepSeek-R1-Zero then trained with RL on problems with checkable answers, rewarding the final answer rather than the reasoning; AIME 2024 rose from 15.6% to 77.9% during training. [deepseek-r1] It used GRPO, which scores each sample against its group instead of training a critic. [shao-2024] R1-Zero mixed languages and was hard to read, so R1 added further stages. [deepseek-r1]
- **Why hallucination starts:** generating only valid text is at least as hard as judging validity. For arbitrary facts with no pattern, such as birthdays, if 20% appear exactly once in training, expect a base model to be wrong on at least about 20% of them. [kalai-2025] This holds for *calibrated* models even with error-free data. [kalai-2024]
- **Why it survives:** under right-or-wrong grading, abstaining is never optimal. [kalai-2025] The proposed fix states a threshold t: wrong answers cost t/(1-t) points, "I don't know" costs 0, so answer only if confidence exceeds t. [kalai-2025] At t = 0.9 the penalty is 9; at 0.75 the formula gives 3 (the arXiv v1 text prints 2, apparently a slip; use 0.5→1 or 0.9→9).
- **Inside one model:** in Claude, a default "can't answer" circuit is switched off by a "known entity" feature. If a name is familiar but the facts are missing, it can misfire. [anthropic-tracing-2025]

### Worked example for the scene
**A. Learning, one example repeated [illustrative logits, exact arithmetic, learning rate 1, applied directly to the logits]:** correct token = C.

| step | p(A) | p(B) | **p(C)** | p(D) | loss |
|---|---|---|---|---|---|
| 0 | .474 | .287 | **.174** | .064 | 1.747 |
| 1 | .304 | .223 | **.411** | .062 | 0.889 |
| 2 | .187 | .148 | **.616** | .049 | 0.484 |
| 3 | .126 | .104 | **.733** | .037 | 0.310 |

Start logits 2, 1.5, 1, 0. First gradient: .474, .287, -.826, .064. Real training changes shared weights over many examples, not one row of logits.

**B. Real surprise, per token [measured, GPT-2 small]:** "She poured the coffee into the cup." Loss: poured 10.69, the 2.47, coffee 4.09, into 2.05, the 1.62, cup 1.81, `.` 2.14. Check: -ln(0.164) = 1.81, the "cup" bar from chapter 1.

**C. The temperature dial [measured, GPT-2 small], same prompt as chapter 1:**

| T | cup | mug | glass | bowl | tokens needed for top-p 0.9 |
|---|---|---|---|---|---|
| 0.5 | 72.4% | 6.9% | 6.8% | 5.1% | 4 |
| 0.7 | 45.3% | 8.5% | 8.3% | 6.8% | 36 |
| 1.0 | 16.4% | 5.1% | 5.0% | 4.4% | 1,033 |
| 1.5 | 2.7% | 1.3% | 1.2% | 1.1% | 9,316 |

**D. Guessing pays [derived]:** a birthday guess is right about 1 time in 365. Right-or-wrong scoring: guess averages 0.27%, "I don't know" gets 0. With a 9-point penalty the guess averages about -8.97, so silence wins.

### Misconceptions
- "It keeps learning from my chat." Weights stay fixed while it generates; examples in the prompt work without updates [gpt3-2020]. Providers may use chats for later training, depending on policy.
- "Hallucination is a mysterious glitch." It follows from ordinary statistics and incentives. [openai-hallucinate-2025]
- "Hallucination is inevitable." For calibrated base models, some error is expected; a system that abstains can avoid it. [kalai-2025]
- "Bigger models are always better." Data, post-training and running cost all count. [hoffmann-2022] [ouyang-2022]
- "The displayed reasoning is what the model really did." Tested models often left out a hint they had used: they disclosed it 25% (Claude 3.7 Sonnet) and 39% (DeepSeek R1) of the time overall. [chen-2025]

### Uncertain or contested
- **Does RL teach new reasoning? [contested]** DeepSeek describes emergent strategies [deepseek-r1]; Yue and colleagues found base models catch up given enough attempts, suggesting RL mostly makes existing ability more reliable [yue-2025].
- **Chinchilla's third fitting method** was found faulty by Epoch AI, but the corrected fit agreed with the paper's other two, so the equal-scaling rule stands. [besiroglu-2024]
- **Min-p sampling:** its paper claims better quality and diversity [nguyen-2025]; a re-analysis found no advantage [schaeffer-2025]. Leave it out or say it is disputed.
- **The hallucination account** is a theory with supporting evidence. It is by OpenAI and Georgia Tech authors; whether changed scoring will fix deployed systems is not yet shown. [kalai-2025]
