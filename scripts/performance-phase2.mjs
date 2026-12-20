const classify = (text) => {
  const normalized = text.toLowerCase();
  if (/stock|shelf|out of stock|స్టాక్|स्टॉक/.test(normalized)) return "stock";
  if (/safety|fall|broken|tile|ప్రమాద|खतरा/.test(normalized)) return "safety";
  if (/rude|staff|help|స్టాఫ్|कर्मचारी/.test(normalized)) return "service";
  return "billing";
};

const items = Array.from({ length: 1000 }, (_, index) => ({
  text: ["bill mismatch", "stock unavailable", "staff rude", "broken floor tile"][index % 4],
}));
const started = performance.now();
const output = items.map((item) => classify(item.text));
const elapsedMs = performance.now() - started;
if (output.length !== 1000) throw new Error("Classification count mismatch");
if (elapsedMs >= 60_000) throw new Error(`Classification exceeded one minute: ${elapsedMs.toFixed(0)}ms`);
console.log(`Classified ${output.length} items in ${elapsedMs.toFixed(2)}ms (<60000ms).`);
