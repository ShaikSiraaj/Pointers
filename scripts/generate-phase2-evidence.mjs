import { mkdir, writeFile } from "node:fs/promises";

const templates = {
  billing: [
    ["The bill was incorrect and the price did not match", "English", "medium"],
    ["బిల్ తప్పుగా వచ్చింది మరియు ధర సరిపోలలేదు", "Telugu", "medium"],
    ["मेरा बिल गलत है और भुगतान में समस्या है", "Hindi", "medium"],
    ["Bill price mismatch ayyindi", "Code-mixed", "medium"],
  ],
  stock: [
    ["The shelf is empty and the product is unavailable", "English", "low"],
    ["ఉత్పత్తి స్టాక్‌లో లేదు", "Telugu", "medium"],
    ["यह सामान आउट ऑफ स्टॉक है", "Hindi", "medium"],
    ["Stock product kavali ledu", "Code-mixed", "low"],
  ],
  service: [
    ["The staff was rude and did not help me", "English", "high"],
    ["స్టాఫ్ చెడ్డగా మాట్లాడారు", "Telugu", "high"],
    ["कर्मचारी ने कोई मदद नहीं की", "Hindi", "medium"],
    ["Staff rude ga behave chesaru", "Code-mixed", "high"],
  ],
  safety: [
    ["There is a broken floor tile and a customer could fall", "English", "high"],
    ["మైదానంలో ప్రమాదకరమైన విరిగిన టైల్ ఉంది", "Telugu", "high"],
    ["फर्श पर टूटे हुए टाइल से गिरने का खतरा है", "Hindi", "high"],
    ["Floor very dangerous, slip risk undi", "Code-mixed", "high"],
  ],
};

const categories = Object.keys(templates);
const rows = [];
for (let index = 0; index < 360; index += 1) {
  const category = categories[index % categories.length];
  const [text, language, severity] = templates[category][Math.floor(index / categories.length) % 4];
  rows.push({
    id: `FB-${String(index + 1).padStart(4, "0")}`,
    text,
    language,
    category,
    severity,
    store: `STORE-${String((index % 6) + 1).padStart(2, "0")}`,
  });
}

const headers = Object.keys(rows[0]);
const csv = [
  headers.join(","),
  ...rows.map((row) => headers.map((header) => `"${String(row[header]).replaceAll('"', '""')}"`).join(",")),
].join("\n");

await mkdir("data", { recursive: true });
await mkdir("test-evidence", { recursive: true });
await writeFile("data/phase2_multilingual_feedback.csv", `${csv}\n`);
await writeFile("test-evidence/dataset_summary.json", JSON.stringify({
  items: rows.length,
  languages: ["English", "Telugu", "Hindi", "Code-mixed"],
  categories,
  heldOutPercent: 20,
}, null, 2));
console.log(`Generated ${rows.length} multilingual labelled feedback items.`);
