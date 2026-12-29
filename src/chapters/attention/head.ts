// Measured in GPT-2 small (2019): the row for " it" in "The animal didn't cross the street because it was too tired".
// Layers and heads count from 0. The last three tokens come after " it", so the mask makes their weights exactly 0.
export const TOKENS = ['The', 'animal', 'didn', '’t', 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired'];
export const IT = 8;
/** Layer 4, head 3. */
export const HEAD_A = [0.085, 0.846, 0.019, 0.003, 0.01, 0.005, 0.004, 0.011, 0.017];
/** Layer 5, head 10. Only its four largest weights are in our notes; the other five share the remaining 0.135. */
export const HEAD_B = [0.098, 0.413, 0.129, null, 0.225, null, null, null, null];
