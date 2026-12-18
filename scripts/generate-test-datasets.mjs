import { log } from "node:console";
import { mkdir, writeFile } from "node:fs/promises";
import { URL, fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const OUTPUT_DIR = fileURLToPath(new URL("../test/data/", import.meta.url));
const AS_OF = new Date("2026-12-18T18:00:00+05:30");
const ORGANIZATION = "Deccan Basket Retail";
const LOCATIONS = [
  "Jubilee Hills",
  "Banjara Hills",
  "Gachibowli",
  "Vijayawada Central",
];
const SHIFTS = ["morning", "afternoon", "evening"];
const LOCAL_SHIFTS = {
  Telugu: ["ఉదయం", "మధ్యాహ్నం", "సాయంత్రం"],
  Hindi: ["सुबह", "दोपहर", "शाम"],
};
const CATEGORIES = [
  {
    name: "Billing and Payment",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "The billing queue took too long, and I waited more than 25 minutes to pay.",
      Telugu: "బిల్లింగ్ క్యూలో చాలా ఆలస్యమైంది; చెల్లించడానికి 25 నిమిషాలకంటే ఎక్కువ వేచి ఉన్నాను.",
      Hindi: "बिलिंग की कतार में बहुत देर हुई; भुगतान के लिए 25 मिनट से अधिक इंतज़ार करना पड़ा।",
      Tenglish: "Billing queue chala slow ga undi; pay cheyyadaniki 25 minutes wait chesanu.",
      Hinglish: "Billing queue bahut slow thi; payment ke liye 25 minutes wait karna pada.",
    },
  },
  {
    name: "Product Availability",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "The item I came to buy was out of stock on the shelf.",
      Telugu: "నేను కొనడానికి వచ్చిన వస్తువు షెల్ఫ్‌లో అందుబాటులో లేదు.",
      Hindi: "जिस सामान को खरीदने आया था, वह शेल्फ़ पर उपलब्ध नहीं था।",
      Tenglish: "Nenu konadaniki vachina item shelf lo out of stock undi.",
      Hinglish: "Jo item lene aaya tha, woh shelf par out of stock tha.",
    },
  },
  {
    name: "Product Quality",
    severity: "High",
    sentiment: "Negative",
    text: {
      English: "The food product I bought smelled spoiled even though it was within date.",
      Telugu: "గడువు తేదీ ముగియకపోయినా నేను కొన్న ఆహార పదార్థం పాడైన వాసన వచ్చింది.",
      Hindi: "तारीख़ बाकी होने के बावजूद खरीदे गए खाद्य उत्पाद से खराब गंध आ रही थी।",
      Tenglish: "Date valid unna kuda nenu konna food item spoiled smell vachindi.",
      Hinglish: "Date valid thi phir bhi jo food item liya usme spoiled smell aa rahi thi.",
    },
  },
  {
    name: "Pricing Issues",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "The shelf price was lower than the amount charged at checkout.",
      Telugu: "షెల్ఫ్‌పై ఉన్న ధర కంటే బిల్లింగ్ సమయంలో ఎక్కువ మొత్తం వసూలు చేశారు.",
      Hindi: "शेल्फ़ पर लिखी कीमत से चेकआउट पर ज़्यादा पैसे लिए गए।",
      Tenglish: "Shelf price takkuva undi kani checkout lo ekkuva charge chesaru.",
      Hinglish: "Shelf price kam thi lekin checkout par zyada charge kiya.",
    },
  },
  {
    name: "Staff Behaviour",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "A staff member spoke rudely when I asked for help finding a product.",
      Telugu: "వస్తువు ఎక్కడ ఉందని అడిగినప్పుడు సిబ్బంది సభ్యుడు అసభ్యంగా మాట్లాడారు.",
      Hindi: "एक उत्पाद ढूँढने में मदद माँगने पर कर्मचारी ने रूखे ढंग से बात की।",
      Tenglish: "Product ekkada undo adigithe staff member rude ga matladaru.",
      Hinglish: "Product kahan hai poocha toh staff member ne rudely baat ki.",
    },
  },
  {
    name: "Store Cleanliness",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "The washroom was dirty and had not been cleaned during my visit.",
      Telugu: "నేను వచ్చినప్పుడు మరుగుదొడ్డి మురికిగా ఉంది, శుభ్రం చేయలేదు.",
      Hindi: "मेरी यात्रा के दौरान शौचालय गंदा था और साफ़ नहीं किया गया था।",
      Tenglish: "Nenu vachinappudu washroom dirty ga undi, clean cheyyaledu.",
      Hinglish: "Main aaya tab washroom dirty tha aur clean nahi kiya gaya tha.",
    },
  },
  {
    name: "Delivery Issues",
    severity: "High",
    sentiment: "Negative",
    text: {
      English: "My delivery arrived late, and the package was damaged.",
      Telugu: "నా డెలివరీ ఆలస్యంగా వచ్చింది, ప్యాకేజీ కూడా దెబ్బతింది.",
      Hindi: "मेरा ऑर्डर देर से पहुँचा और पैकेज भी टूटा हुआ था।",
      Tenglish: "Na delivery late ga vachindi, package kuda damage ayyindi.",
      Hinglish: "Meri delivery late aayi aur package bhi damaged tha.",
    },
  },
  {
    name: "Digital Application Issues",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "The shopping app crashed when I tried to pay for my order.",
      Telugu: "ఆర్డర్‌కు చెల్లించడానికి ప్రయత్నించినప్పుడు షాపింగ్ యాప్ నిలిచిపోయింది.",
      Hindi: "ऑर्डर का भुगतान करते समय शॉपिंग ऐप बंद हो गया।",
      Tenglish: "Order pay cheyyadaniki try chesthe shopping app crash ayyindi.",
      Hinglish: "Order pay karne ki koshish ki toh shopping app crash ho gayi.",
    },
  },
  {
    name: "Return and Refund",
    severity: "Medium",
    sentiment: "Negative",
    text: {
      English: "I returned the item, but the refund has not reached my account.",
      Telugu: "వస్తువును తిరిగి ఇచ్చినా, రీఫండ్ నా ఖాతాకు ఇంకా రాలేదు.",
      Hindi: "सामान लौटाने के बाद भी रिफ़ंड मेरे खाते में नहीं आया।",
      Tenglish: "Item return chesanu kani refund inka na account ki raledu.",
      Hinglish: "Item return kiya lekin refund abhi tak account mein nahi aaya.",
    },
  },
  {
    name: "Positive Feedback",
    severity: "Low",
    sentiment: "Positive",
    text: {
      English: "The staff were helpful, and I found everything I needed.",
      Telugu: "సిబ్బంది సహాయకరంగా ఉన్నారు, నాకు కావాల్సినవన్నీ దొరికాయి.",
      Hindi: "कर्मचारी मददगार थे और मुझे ज़रूरत की सारी चीज़ें मिल गईं।",
      Tenglish: "Staff helpful ga unnaru, naaku kavalsinavanni dorikayi.",
      Hinglish: "Staff helpful tha aur mujhe zaroori saari cheezein mil gayi.",
    },
  },
];

const LANGUAGE_GROUPS = [
  { style: "English", label: "English", count: 8, testPerCategory: (index) => (index < 6 ? 2 : 1) },
  { style: "Telugu", label: "Telugu", count: 6, testPerCategory: (index) => (index < 2 ? 2 : 1) },
  { style: "Hindi", label: "Hindi", count: 6, testPerCategory: (index) => (index < 2 ? 2 : 1) },
  { style: "Tenglish", label: "Mixed", count: 6, testPerCategory: (index) => (index < 2 ? 2 : 1) },
  { style: "Hinglish", label: "Mixed", count: 6, testPerCategory: (index) => (index < 2 ? 2 : 1) },
];

function randomFor(seed) {
  let state = seed >>> 0;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function shuffle(items, seed) {
  const result = [...items];
  const random = randomFor(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function customerDetail(style, location, shiftIndex) {
  const shift = LOCAL_SHIFTS[style]?.[shiftIndex] || SHIFTS[shiftIndex];
  if (style === "Telugu") return `ఈ సమస్య ${location}లో ${shift} సమయంలో జరిగింది.`;
  if (style === "Hindi") return `यह समस्या ${location} में ${shift} के समय हुई।`;
  if (style === "Tenglish") return `Ee issue ${location} lo ${shift} time lo jarigindi.`;
  if (style === "Hinglish") return `Yeh issue ${location} mein ${shift} ke time hua.`;
  return `I noticed this during my ${shift} visit to ${location}.`;
}

function customerFeedback() {
  const rows = [];
  let sequence = 1;
  for (let categoryIndex = 0; categoryIndex < CATEGORIES.length; categoryIndex += 1) {
    const category = CATEGORIES[categoryIndex];
    for (const language of LANGUAGE_GROUPS) {
      const candidates = Array.from({ length: language.count }, (_, variant) => {
        const location = LOCATIONS[(categoryIndex + variant) % LOCATIONS.length];
        const shiftIndex = (categoryIndex + variant) % SHIFTS.length;
        return {
          record_id: `CUST-${String(sequence + variant).padStart(4, "0")}`,
          organization: ORGANIZATION,
          submitted_at: new Date(AS_OF.getTime() - (variant * 3 + categoryIndex) * 86400000).toISOString(),
          feedback_text: `${category.text[language.style]} ${customerDetail(language.style, location, shiftIndex)}`,
          language_label: language.label,
          script_or_style: language.style,
          category_label: category.name,
          severity_label: category.severity,
          sentiment_label: category.sentiment,
          split: "train",
          source: "synthetic_template",
          is_synthetic: true,
        };
      });
      const heldOut = shuffle(candidates, 9100 + categoryIndex * 17 + language.count).slice(
        0,
        language.testPerCategory(categoryIndex)
      );
      const heldOutIds = new Set(heldOut.map((row) => row.record_id));
      for (const row of candidates) {
        if (heldOutIds.has(row.record_id)) row.split = "test";
      }
      rows.push(...candidates);
      sequence += language.count;
    }
  }
  return rows;
}

const EMPLOYEE_CATEGORIES = [
  {
    category: "Workload and Staffing",
    severity: "Medium",
    sentiment: "Negative",
    makeText: ({ shift, location, variant }) =>
      `The ${shift} team at ${location} is short-staffed, and customer queues grew during ${variant} this week.`,
  },
  {
    category: "Scheduling and Flexibility",
    severity: "Low",
    sentiment: "Negative",
    makeText: ({ shift, variant }) =>
      `My ${shift} rota changed only ${variant} before the shift, making it difficult to plan personal commitments.`,
  },
  {
    category: "Tools and Equipment",
    severity: "Medium",
    sentiment: "Negative",
    makeText: ({ location, variant }) =>
      `The checkout scanner at ${location} stopped responding ${variant} this week, so we had to call for assistance.`,
  },
  {
    category: "Management Communication",
    severity: "Low",
    sentiment: "Negative",
    makeText: ({ variant }) =>
      `The process update was shared ${variant} before it took effect, and our team was unsure which steps to follow.`,
  },
  {
    category: "Workplace Safety",
    severity: "High",
    sentiment: "Negative",
    makeText: ({ shift, location, variant }) =>
      `A spill near the stockroom entrance at ${location} remained unmarked for ${variant} during the ${shift} shift.`,
  },
  {
    category: "Pay and Benefits",
    severity: "Medium",
    sentiment: "Negative",
    makeText: ({ variant }) =>
      `My overtime entry for ${variant} is missing from the payslip, and I have asked the payroll team to review it.`,
  },
  {
    category: "Training and Development",
    severity: "Low",
    sentiment: "Negative",
    makeText: ({ shift, variant }) =>
      `I need another practice session on the updated checkout workflow before the ${shift} shift ${variant}.`,
  },
  {
    category: "Positive Recognition",
    severity: "Low",
    sentiment: "Positive",
    makeText: ({ location, shift, variant }) =>
      `My supervisor gave clear support at ${location} during the ${shift} rush ${variant}, and the team handled it well.`,
  },
];

const EMPLOYEE_VARIANTS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "the start of the month",
  "the mid-month review",
  "the last busy weekend",
];
const DEPARTMENTS = [
  "Store Operations",
  "Customer Support",
  "Supply Chain",
  "Finance",
  "People and Culture",
];
const TENURE_BANDS = ["under 1 year", "1-3 years", "3-5 years", "over 5 years"];
const ACTION_STATUSES = ["open", "under_review", "resolved"];

function employeeOrganizationFeedback() {
  const rows = [];
  for (let index = 0; index < 240; index += 1) {
    const categoryIndex = index % EMPLOYEE_CATEGORIES.length;
    const category = EMPLOYEE_CATEGORIES[categoryIndex];
    const location = LOCATIONS[index % LOCATIONS.length];
    const shift = SHIFTS[index % SHIFTS.length];
    const variant = EMPLOYEE_VARIANTS[index % EMPLOYEE_VARIANTS.length];
    const daysAgo = (index * 7) % 90;
    const minutes = (index * 37) % (12 * 60);
    const submittedAt = new Date(AS_OF.getTime() - daysAgo * 86400000 - minutes * 60000);
    rows.push({
      record_id: `ORG-${String(index + 1).padStart(4, "0")}`,
      organization: ORGANIZATION,
      organization_type: "fictional_retail_chain",
      industry: "Retail",
      submitted_at: submittedAt.toISOString(),
      employee_id: `EMP-SYN-${String((index % 60) + 1).padStart(3, "0")}`,
      employee_identity: "pseudonymous_synthetic_id",
      department: DEPARTMENTS[index % DEPARTMENTS.length],
      location,
      tenure_band: TENURE_BANDS[index % TENURE_BANDS.length],
      feedback_text: category.makeText({ shift, location, variant }),
      language_label: "English",
      category_label: category.category,
      sentiment_label: category.sentiment,
      severity_label: category.severity,
      rating_1_to_5: category.sentiment === "Positive" ? 4 + (index % 2) : 2 + (index % 2),
      action_status: ACTION_STATUSES[index % ACTION_STATUSES.length],
      snapshot_as_of: AS_OF.toISOString(),
      source: "synthetic_time_series_simulation",
      is_synthetic: true,
    });
  }
  return rows;
}

function assertDataset(rows, { expectedCount, name, testCount }) {
  if (rows.length !== expectedCount) {
    throw new Error(`${name}: expected ${expectedCount} rows; found ${rows.length}.`);
  }
  const ids = new Set(rows.map((row) => row.record_id));
  if (ids.size !== rows.length) throw new Error(`${name}: duplicate record IDs found.`);
  for (const row of rows) {
    if (!row.feedback_text || !row.category_label || !row.severity_label || row.is_synthetic !== true) {
      throw new Error(`${name}: incomplete or non-synthetic record ${row.record_id}.`);
    }
  }
  if (testCount !== undefined && rows.filter((row) => row.split === "test").length !== testCount) {
    throw new Error(`${name}: expected ${testCount} held-out records.`);
  }
}

async function writeDataset(baseName, rows) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet["!cols"] = Object.keys(rows[0]).map((key) => ({
    wch: Math.min(42, Math.max(key.length + 2, ...rows.slice(0, 40).map((row) => String(row[key] ?? "").length + 2))),
  }));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Data");
  await writeFile(`${OUTPUT_DIR}${baseName}.csv`, `\uFEFF${XLSX.utils.sheet_to_csv(worksheet)}`);
  XLSX.writeFile(workbook, `${OUTPUT_DIR}${baseName}.xlsx`, { compression: true });
}

await mkdir(OUTPUT_DIR, { recursive: true });
const customerRows = customerFeedback();
const employeeRows = employeeOrganizationFeedback();
assertDataset(customerRows, { expectedCount: 320, name: "Multilingual customer feedback", testCount: 64 });
assertDataset(employeeRows, { expectedCount: 240, name: "Employee and organization feedback" });

await Promise.all([
  writeDataset("multilingual_customer_feedback", customerRows),
  writeDataset("employee_organization_feedback", employeeRows),
]);

log(`Created ${customerRows.length} customer records (64 held out) and ${employeeRows.length} employee records.`);
