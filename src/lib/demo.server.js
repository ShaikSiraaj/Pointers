import { SEVERITY_FACTOR, taxonomyFor } from "@/lib/taxonomy";

const RETAIL_LOCATIONS = [
  { name: "Saffron Mart — Jubilee Hills", code: "SRG-JH01", city: "Hyderabad" },
  { name: "Saffron Mart — Banjara Hills", code: "SRG-BH02", city: "Hyderabad" },
  { name: "Saffron Fresh — Gachibowli", code: "SRG-GB03", city: "Hyderabad" },
  { name: "Saffron Mart — Vijayawada Central", code: "SRG-VJ04", city: "Vijayawada" },
];

const EDUCATION_LOCATIONS = [
  { name: "Sunrise Institute — Main Campus", code: "SEI-MAIN", city: "Hyderabad" },
  { name: "Sunrise Institute — North Campus", code: "SEI-NORTH", city: "Hyderabad" },
  { name: "Sunrise Institute — Hostel Block", code: "SEI-HOSTEL", city: "Hyderabad" },
];

const RETAIL_TEMPLATES = [
  {
    text: "The staff are friendly, but billing takes 30 minutes and some milk packets are expired.",
    language: "English",
    sentiment: "Mixed",
    severity: "High",
    rating: 3,
    source: "Customer Review",
    issues: [
      { category: "Staff Behaviour", subcategory: "Helpful staff", sentiment: "Positive", severity: "Low", action: "Recognise the counter team for helpful customer service.", long_term: "Add service recognition to the monthly store review.", evidence: "The staff are friendly" },
      { category: "Billing and Payment", subcategory: "Billing delay", sentiment: "Negative", severity: "Medium", action: "Investigate billing queue times and add a counter at peak hours.", long_term: "Review peak-hour staffing rosters across stores.", evidence: "billing takes 30 minutes" },
      { category: "Expired Products", subcategory: "Expired stock", sentiment: "Negative", severity: "High", action: "Inspect the dairy shelf immediately and remove expired packets.", long_term: "Introduce a daily expiry sweep before store opening.", evidence: "some milk packets are expired" },
    ],
  },
  { text: "Billing counters are always crowded in the evening. Please open more counters between 6 and 9 pm.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Billing and Payment", subcategory: "Billing delay", sentiment: "Negative", severity: "Medium", action: "Add two additional billing counters during evening peak.", long_term: "Model queue length against footfall every quarter.", evidence: "counters are always crowded in the evening" }] },
  { text: "Found expired curd packets on the shelf near the dairy section again this week.", language: "English", sentiment: "Negative", severity: "High", rating: 2, source: "Customer Review", issues: [{ category: "Expired Products", subcategory: "Expired stock", sentiment: "Negative", severity: "High", action: "Clear and re-inspect the dairy section today.", long_term: "Add expiry checks to the daily store opening checklist.", evidence: "expired curd packets on the shelf" }] },
  { text: "Very clean store and helpful staff. Loved the fresh produce section.", language: "English", sentiment: "Positive", severity: "Low", rating: 5, source: "Customer Review", issues: [{ category: "Positive Feedback", subcategory: "Clean store", sentiment: "Positive", severity: "Low", action: "Share the appreciation with the store team.", long_term: "Keep the current cleanliness routine.", evidence: "Very clean store and helpful staff" }] },
  { text: "The air conditioning in aisle 4 is not working and it was extremely hot inside.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Store Infrastructure", subcategory: "AC not working", sentiment: "Negative", severity: "Medium", action: "Raise a maintenance request for the aisle 4 AC unit.", long_term: "Schedule quarterly preventive maintenance for cooling units.", evidence: "air conditioning in aisle 4 is not working" }] },
  { text: "My delivery arrived two days late and the package was damaged.", language: "English", sentiment: "Negative", severity: "High", rating: 1, source: "Online Form", issues: [{ category: "Delivery Issues", subcategory: "Late delivery", sentiment: "Negative", severity: "High", action: "Trace the shipment and issue a replacement for the damaged item.", long_term: "Review the courier partner SLA for this zone.", evidence: "arrived two days late and the package was damaged" }] },
  { text: "Refund for my return has not been processed even after 10 days.", language: "English", sentiment: "Negative", severity: "High", rating: 1, source: "Call-centre Transcript", issues: [{ category: "Return and Refund", subcategory: "Refund delay", sentiment: "Negative", severity: "High", action: "Process the pending refund and confirm with the customer.", long_term: "Automate refund status updates to customers.", evidence: "refund has not been processed even after 10 days" }] },
  { text: "The app keeps crashing whenever I try to apply a coupon at checkout.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Online Form", issues: [{ category: "Digital Application Issues", subcategory: "App crash", sentiment: "Negative", severity: "Medium", action: "Reproduce the coupon crash and ship a fix in the next release.", long_term: "Add automated checkout regression tests.", evidence: "app keeps crashing whenever I try to apply a coupon" }] },
  { text: "Prices on the shelf do not match the amount charged at the billing counter.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Pricing Issues", subcategory: "Price mismatch", sentiment: "Negative", severity: "Medium", action: "Audit shelf labels for the reported SKUs and correct them.", long_term: "Add a weekly price-label audit to store operations.", evidence: "Prices on the shelf do not match" }] },
  { text: "The store was clean but the washroom was not maintained at all.", language: "English", sentiment: "Negative", severity: "Medium", rating: 3, source: "Customer Review", issues: [{ category: "Store Cleanliness", subcategory: "Washroom hygiene", sentiment: "Negative", severity: "Medium", action: "Deep clean the washroom and increase inspection frequency.", long_term: "Log washroom checks every two hours during trading.", evidence: "washroom was not maintained" }] },
  { text: "బిల్లింగ్ కౌంటర్‌లో చాలా సమయం పడుతుంది, సిబ్బంది మాత్రం సహాయంగా ఉన్నారు.", language: "Telugu", sentiment: "Mixed", severity: "Medium", rating: 3, source: "Store Feedback", issues: [{ category: "Billing and Payment", subcategory: "Billing delay", sentiment: "Negative", severity: "Medium", action: "Reduce billing wait time during evening hours.", long_term: "Track average billing time per counter weekly.", evidence: "బిల్లింగ్ కౌంటర్‌లో చాలా సమయం పడుతుంది" }] },
  { text: "దుకాణంలో సరుకు అయిపోయింది మరియు ధరలు కూడా ఎక్కువగా ఉన్నాయి.", language: "Telugu", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Product Availability", subcategory: "Out of stock", sentiment: "Negative", severity: "Medium", action: "Replenish the fast-moving SKUs reported by the customer.", long_term: "Align replenishment with local demand forecasts.", evidence: "సరుకు అయిపోయింది" }] },
  { text: "दुकान में सामान खत्म हो गया था और कीमतें भी ज्यादा लगीं।", language: "Hindi", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Product Availability", subcategory: "Out of stock", sentiment: "Negative", severity: "Medium", action: "Check stock levels for the reported category.", long_term: "Review shelf availability twice a week.", evidence: "सामान खत्म हो गया था" }] },
  { text: "स्टाफ का व्यवहार अच्छा था लेकिन बिलिंग में देरी हुई।", language: "Hindi", sentiment: "Mixed", severity: "Medium", rating: 3, source: "Store Feedback", issues: [{ category: "Billing and Payment", subcategory: "Billing delay", sentiment: "Negative", severity: "Medium", action: "Open an extra counter during peak hours.", long_term: "Monitor queue length against footfall.", evidence: "बिलिंग में देरी हुई" }] },
  { text: "Employee concern: my shift timings were changed without notice and overtime is not paid.", language: "English", sentiment: "Negative", severity: "High", rating: 2, source: "Employee Feedback", issues: [{ category: "Employee Concerns", subcategory: "Shift issue", sentiment: "Negative", severity: "High", action: "Review the roster change with the store manager and settle overtime.", long_term: "Publish roster changes at least one week in advance.", evidence: "shift timings were changed without notice" }] },
  { text: "There was a spill near the entrance for hours and the emergency exit was blocked.", language: "English", sentiment: "Negative", severity: "Critical", rating: 1, source: "Customer Review", issues: [{ category: "Safety and Security", subcategory: "Fire hazard", sentiment: "Negative", severity: "Critical", action: "Clear the blocked exit immediately and log a safety incident.", long_term: "Add hourly safety walkthroughs to the store checklist.", evidence: "emergency exit was blocked" }] },
  { text: "Great discounts this week, but many items were out of stock.", language: "English", sentiment: "Mixed", severity: "Low", rating: 4, source: "Customer Review", issues: [{ category: "Product Availability", subcategory: "Out of stock", sentiment: "Negative", severity: "Low", action: "Increase stock depth for promoted items.", long_term: "Plan promotion stock with merchandising in advance.", evidence: "many items were out of stock" }] },
  { text: "Trolleys are broken and there was nobody at the help desk for a long time.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Store Feedback", issues: [{ category: "Customer Service", subcategory: "Slow response", sentiment: "Negative", severity: "Medium", action: "Repair damaged trolleys and staff the help desk at all times.", long_term: "Add equipment checks to the daily opening routine.", evidence: "nobody at the help desk" }] },
];

const EDUCATION_TEMPLATES = [
  {
    text: "The professor teaches very well, but the laboratory computers are not working, Wi-Fi is slow, and hostel food quality is poor.",
    language: "English",
    sentiment: "Mixed",
    severity: "High",
    rating: 3,
    source: "Student Feedback",
    issues: [
      { category: "Teaching Quality", subcategory: "Explains well", sentiment: "Positive", severity: "Low", action: "Share the positive feedback with the faculty member.", long_term: "Include peer teaching reviews each semester.", evidence: "The professor teaches very well" },
      { category: "Laboratory Facilities", subcategory: "Computers not working", sentiment: "Negative", severity: "High", action: "Repair or replace the non-functional laboratory computers this week.", long_term: "Introduce a monthly lab equipment audit.", evidence: "laboratory computers are not working" },
      { category: "Internet and Wi-Fi", subcategory: "Slow wifi", sentiment: "Negative", severity: "Medium", action: "Run a bandwidth test in the lab block and add access points.", long_term: "Upgrade campus Wi-Fi capacity each academic year.", evidence: "Wi-Fi is slow" },
      { category: "Food and Canteen", subcategory: "Food quality", sentiment: "Negative", severity: "Medium", action: "Review the hostel menu and conduct a hygiene inspection.", long_term: "Set up a monthly student food committee.", evidence: "hostel food quality is poor" },
    ],
  },
  { text: "Exam results were delayed by three weeks with no communication from the examination cell.", language: "English", sentiment: "Negative", severity: "High", rating: 2, source: "Student Feedback", issues: [{ category: "Examination Issues", subcategory: "Result delay", sentiment: "Negative", severity: "High", action: "Publish a revised result timeline and notify students.", long_term: "Track evaluation turnaround per department.", evidence: "results were delayed by three weeks" }] },
  { text: "The library has very few copies of the reference books we need for the final year.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Student Feedback", issues: [{ category: "Library Facilities", subcategory: "Book shortage", sentiment: "Negative", severity: "Medium", action: "Procure additional copies of the requested titles.", long_term: "Collect title requests every semester.", evidence: "very few copies of the reference books" }] },
  { text: "Hostel water supply is irregular in the morning and the bathrooms are not cleaned regularly.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Parent Feedback", issues: [{ category: "Hostel Facilities", subcategory: "Water supply", sentiment: "Negative", severity: "Medium", action: "Check the hostel water pump and publish a cleaning schedule.", long_term: "Add daily hostel upkeep logs.", evidence: "Hostel water supply is irregular" }] },
  { text: "Canteen food is unhygienic and overpriced compared to the quality served.", language: "English", sentiment: "Negative", severity: "High", rating: 1, source: "Student Feedback", issues: [{ category: "Food and Canteen", subcategory: "Hygiene", sentiment: "Negative", severity: "High", action: "Conduct an unannounced kitchen inspection and review pricing.", long_term: "Publish monthly hygiene scores for the canteen.", evidence: "Canteen food is unhygienic" }] },
  { text: "Bus route 4 is always late and overcrowded in the morning.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Parent Feedback", issues: [{ category: "Transportation", subcategory: "Bus delay", sentiment: "Negative", severity: "Medium", action: "Add one additional bus on route 4 for the morning shift.", long_term: "Track route punctuality weekly.", evidence: "Bus route 4 is always late" }] },
  { text: "The new syllabus is relevant and the faculty support has been excellent this semester.", language: "English", sentiment: "Positive", severity: "Low", rating: 5, source: "Student Feedback", issues: [{ category: "Positive Feedback", subcategory: "Great teaching", sentiment: "Positive", severity: "Low", action: "Share the appreciation with the academic team.", long_term: "Continue the current curriculum review cycle.", evidence: "faculty support has been excellent" }] },
  { text: "Wi-Fi does not work in the second floor classrooms and we miss online submissions.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Student Feedback", issues: [{ category: "Internet and Wi-Fi", subcategory: "No connectivity", sentiment: "Negative", severity: "Medium", action: "Install an access point on the second floor.", long_term: "Map coverage gaps across all blocks.", evidence: "Wi-Fi does not work in the second floor classrooms" }] },
  { text: "Lab equipment in the physics laboratory is outdated and some of it is unsafe to use.", language: "English", sentiment: "Negative", severity: "High", rating: 1, source: "Faculty Feedback", issues: [{ category: "Laboratory Facilities", subcategory: "Lab safety", sentiment: "Negative", severity: "High", action: "Quarantine the unsafe equipment and request replacements.", long_term: "Schedule annual equipment safety certification.", evidence: "some of it is unsafe to use" }] },
  { text: "The placement cell has invited very few companies this semester.", language: "English", sentiment: "Negative", severity: "Medium", rating: 3, source: "Student Feedback", issues: [{ category: "Placement and Career Support", subcategory: "Few companies", sentiment: "Negative", severity: "Medium", action: "Add at least five recruiting partners before the next drive.", long_term: "Build a year-round employer pipeline.", evidence: "invited very few companies" }] },
  { text: "లైబ్రరీలో పుస్తకాలు సరిపోతలేవు, చాలా మంది విద్యార్థులు ఇబ్బంది పడుతున్నారు.", language: "Telugu", sentiment: "Negative", severity: "Medium", rating: 2, source: "Student Feedback", issues: [{ category: "Library Facilities", subcategory: "Book shortage", sentiment: "Negative", severity: "Medium", action: "Add more copies of the high-demand titles.", long_term: "Review library demand each semester.", evidence: "పుస్తకాలు సరిపోతలేవు" }] },
  { text: "క్లాస్‌రూమ్‌లో ప్రొజెక్టర్ పనిచేయడం లేదు, ఉపాధ్యాయుల బోధన బాగుంది.", language: "Telugu", sentiment: "Mixed", severity: "Medium", rating: 4, source: "Student Feedback", issues: [{ category: "Classroom Infrastructure", subcategory: "Projector", sentiment: "Negative", severity: "Medium", action: "Repair the classroom projector.", long_term: "Check classroom equipment every month.", evidence: "ప్రొజెక్టర్ పనిచేయడం లేదు" }] },
  { text: "परीक्षा की तारीखें बार-बार बदल रही हैं, इससे तैयारी प्रभावित हो रही है।", language: "Hindi", sentiment: "Negative", severity: "High", rating: 2, source: "Student Feedback", issues: [{ category: "Examination Issues", subcategory: "Result delay", sentiment: "Negative", severity: "High", action: "Publish a fixed examination calendar for the term.", long_term: "Freeze exam dates at the start of the semester.", evidence: "परीक्षा की तारीखें बार-बार बदल रही हैं" }] },
  { text: "हॉस्टल का खाना ठीक नहीं है और सफाई भी कम है।", language: "Hindi", sentiment: "Negative", severity: "Medium", rating: 2, source: "Parent Feedback", issues: [{ category: "Hostel Facilities", subcategory: "Cleanliness", sentiment: "Negative", severity: "Medium", action: "Increase hostel cleaning frequency and review the mess menu.", long_term: "Publish a weekly hostel inspection report.", evidence: "सफाई भी कम है" }] },
  { text: "Confidential: a senior student is harassing juniors in the hostel at night and nobody is acting on it.", language: "English", sentiment: "Negative", severity: "Critical", rating: 1, source: "Online Form", issues: [{ category: "Confidential Grievances", subcategory: "Harassment", sentiment: "Negative", severity: "Critical", action: "Escalate immediately to the authorised safeguarding team and verify the report privately.", long_term: "Strengthen hostel night supervision and reporting channels.", evidence: "a senior student is harassing juniors" }] },
  { text: "The administration takes weeks to issue a bonafide certificate.", language: "English", sentiment: "Negative", severity: "Medium", rating: 2, source: "Student Feedback", issues: [{ category: "Administration", subcategory: "Certificates", sentiment: "Negative", severity: "Medium", action: "Clear the pending certificate requests and publish a turnaround time.", long_term: "Digitise the certificate request workflow.", evidence: "takes weeks to issue a bonafide certificate" }] },
  { text: "Classrooms are clean and the new mentoring programme is genuinely helpful.", language: "English", sentiment: "Positive", severity: "Low", rating: 5, source: "Student Feedback", issues: [{ category: "Positive Feedback", subcategory: "Supportive staff", sentiment: "Positive", severity: "Low", action: "Continue the mentoring programme and thank the mentors.", long_term: "Expand mentoring to all first-year sections.", evidence: "mentoring programme is genuinely helpful" }] },
  { text: "The fees payment portal fails on the last date and support does not respond.", language: "English", sentiment: "Negative", severity: "High", rating: 1, source: "Parent Feedback", issues: [{ category: "Administration", subcategory: "Fees", sentiment: "Negative", severity: "High", action: "Extend the payment window and fix the portal failure.", long_term: "Load-test the fee portal before every deadline.", evidence: "fees payment portal fails on the last date" }] },
];

const SCORE_BASE = { Low: 30, Medium: 52, High: 74, Critical: 88 };

function daysAgo(days, hourOffset = 0) {
  return new Date(Date.now() - days * 86400000 + hourOffset * 3600000).toISOString();
}

async function bulkChunks(entity, rows, size = 40) {
  const created = [];
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size);
    const result = await entity.bulkCreate(chunk);
    created.push(...(Array.isArray(result) ? result : chunk));
  }
  return created;
}

async function seedOne(db, user, config) {
  const sr = db.asServiceRole;
  const taxonomy = taxonomyFor(config.domain);
  const now = new Date();
  const org = await sr.entities.Organization.create({
    name: config.name,
    domain: config.domain,
    type: config.type,
    city: config.city,
    address: config.address,
    contact_email: config.email,
    is_demo: true,
    demo_key: config.key,
    status: "active",
    members: [user.id],
    admin_ids: [user.id],
    priority_weights: { severity: 0.35, frequency: 0.2, trend: 0.2, impact: 0.15, actionability: 0.1 },
    priority_thresholds: { low: 34, medium: 59, high: 79 },
    sla_hours: 48,
    retention_days: 730,
    emerging_multiplier: 1.8,
    ai_provider: "builtin",
  });

  const departments = await bulkChunks(
    sr.entities.Department,
    taxonomy.departments.map((name, index) => ({
      organization_id: org.id,
      name,
      code: `${config.key.toUpperCase()}-${String(index + 1).padStart(2, "0")}`,
      description: `${name} team for ${config.name}`,
      email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@demo.feedback360.ai`,
      active: true,
    }))
  );

  const locations = await bulkChunks(
    sr.entities.Location,
    config.locations.map((loc) => ({
      organization_id: org.id,
      name: loc.name,
      code: loc.code,
      type: config.domain === "retail" ? "store" : "campus",
      city: loc.city,
      address: `${loc.name}, ${loc.city}`,
      active: true,
      manager_email: user.email,
    }))
  );

  const categories = await bulkChunks(
    sr.entities.IssueCategory,
    taxonomy.categories.map((cat, index) => {
      const dept = departments.find((d) => d.name === cat.department);
      return {
        organization_id: org.id,
        domain: config.domain,
        name: cat.name,
        description: `${cat.name} feedback for ${config.name}`,
        department_id: dept?.id || "",
        department_name: dept?.name || cat.department,
        subcategories: cat.subcategories,
        min_severity: cat.min_severity,
        resolution_deadline_hours: cat.resolution_deadline_hours,
        escalation_after_hours: Math.round(cat.resolution_deadline_hours * 1.5),
        sensitive: Boolean(cat.sensitive),
        active: true,
        sort_order: index,
      };
    })
  );

  await bulkChunks(
    sr.entities.FeedbackSource,
    taxonomy.sources.map((name) => ({ organization_id: org.id, name, active: true }))
  );

  const memberSeeds = [
    { name: "Priya Nair", role: "manager", title: "Operations Manager" },
    { name: "Rahul Verma", role: "department_owner", title: "Department Lead" },
    { name: "Anjali Rao", role: "department_owner", title: "Quality Lead" },
    { name: "Kiran Kumar", role: "submitter", title: "Team Member" },
  ];
  await bulkChunks(
    sr.entities.Membership,
    [
      {
        organization_id: org.id,
        user_id: user.id,
        user_email: user.email,
        full_name: user.full_name || user.email,
        role: "org_admin",
        status: "active",
        job_title: "Organization Administrator",
        location_ids: locations.map((l) => l.id),
        department_ids: departments.map((d) => d.id),
      },
      ...memberSeeds.map((member, index) => ({
        organization_id: org.id,
        user_id: `demo-user-${config.key}-${index}`,
        user_email: `${member.name.toLowerCase().replace(/\s+/g, ".")}@demo.feedback360.ai`,
        full_name: member.name,
        role: member.role,
        status: "active",
        job_title: member.title,
        location_ids: [locations[index % locations.length].id],
        department_ids: [departments[index % departments.length].id],
      })),
    ]
  );

  const rows = [];
  const meta = [];
  const templates = config.templates;
  for (let i = 0; i < 78; i += 1) {
    const template = templates[i % templates.length];
    const location = locations[i % locations.length];
    const ageDays = 1 + ((i * 7) % 40);
    rows.push({
      organization_id: org.id,
      reference: `FB-${config.key.slice(0, 2).toUpperCase()}${String(1000 + i)}`,
      location_id: location.id,
      category: template.issues[0].category,
      rating: template.rating,
      text: template.text,
      source: template.source,
      language: template.language,
      detected_language: template.language,
      summary: template.issues[0].action,
      is_anonymous: i % 5 === 0,
      status: "analyzed",
      sentiment: template.sentiment,
      severity: template.severity,
      priority_score: SCORE_BASE[template.severity] || 50,
      actionable: template.issues.some((issue) => issue.severity !== "Low"),
      confidence: 0.82,
      human_review_required: template.severity === "Critical",
      ai_model: "builtin:feedback360-engine",
      analyzed_at: daysAgo(ageDays, 1),
      visibility: template.issues.some((issue) => issue.category.includes("Confidential") || issue.category === "Safety and Security")
        ? "restricted"
        : "standard",
      issue_count: template.issues.length,
      related_count: 0,
      submitted_at: daysAgo(ageDays, i % 12),
      created_by_name: i % 5 === 0 ? "Anonymous" : "Demo submitter",
      department_id:
        departments.find((d) => d.name === taxonomy.categories.find((c) => c.name === template.issues[0].category)?.department)?.id || "",
    });
    meta.push(template);
  }

  // Deliberate spike in the last week so emerging detection has real evidence.
  const spikeCategory = config.domain === "retail" ? "Billing and Payment" : "Internet and Wi-Fi";
  const spikeTemplate = templates.find((t) => t.issues[0].category === spikeCategory) || templates[1];
  for (let i = 0; i < 24; i += 1) {
    const location = locations[0];
    rows.push({
      organization_id: org.id,
      reference: `FB-${config.key.slice(0, 2).toUpperCase()}${String(2000 + i)}`,
      location_id: location.id,
      category: spikeCategory,
      rating: 2,
      text: spikeTemplate.text,
      source: spikeTemplate.source,
      language: i % 4 === 0 ? "Hindi" : "English",
      detected_language: i % 4 === 0 ? "Hindi" : "English",
      summary: spikeTemplate.issues[0].action,
      is_anonymous: false,
      status: "analyzed",
      sentiment: "Negative",
      severity: "Medium",
      priority_score: 58,
      actionable: true,
      confidence: 0.86,
      human_review_required: false,
      ai_model: "builtin:feedback360-engine",
      analyzed_at: daysAgo(i % 6, 2),
      visibility: "standard",
      issue_count: 1,
      related_count: 0,
      submitted_at: daysAgo(i % 6, 3),
      created_by_name: "Demo submitter",
      department_id:
        departments.find((d) => d.name === taxonomy.categories.find((c) => c.name === spikeCategory)?.department)?.id || "",
    });
    meta.push(spikeTemplate);
  }

  const createdFeedback = await bulkChunks(sr.entities.Feedback, rows);

  const issueRows = [];
  const issueMeta = [];
  createdFeedback.forEach((fb, index) => {
    const template = meta[index];
    if (!template) return;
    template.issues.forEach((issue) => {
      const category = categories.find((c) => c.name === issue.category);
      const department = departments.find((d) => d.id === category?.department_id);
      const score = Math.min(
        100,
        (SCORE_BASE[issue.severity] || 45) + (issue.sentiment === "Positive" ? -12 : 0) + (index % 7)
      );
      issueRows.push({
        organization_id: org.id,
        feedback_id: fb.id,
        location_id: fb.location_id,
        department_id: department?.id || "",
        department_name: department?.name || "",
        category: issue.category,
        subcategory: issue.subcategory,
        sentiment: issue.sentiment,
        severity: issue.severity,
        actionable: issue.severity !== "Low" && issue.sentiment !== "Positive",
        recommended_action: issue.action,
        long_term_action: issue.long_term || "",
        priority_score: score,
        priority_breakdown: {
          score,
          level: score >= 80 ? "Critical" : score >= 60 ? "High" : score >= 35 ? "Medium" : "Low",
          factors: {
            severity: SEVERITY_FACTOR[issue.severity] || 0.4,
            frequency: 0.4,
            trend: 0.3,
            impact: category?.sensitive ? 1 : 0.6,
            actionability: issue.sentiment === "Positive" ? 0 : 1,
          },
          weights: { severity: 0.35, frequency: 0.2, trend: 0.2, impact: 0.15, actionability: 0.1 },
          reason: `Severity ${Math.round((SEVERITY_FACTOR[issue.severity] || 0.4) * 100)}% · Frequency 40% · Trend 30% · Impact 60% · Actionability 100%`,
        },
        confidence: 0.84,
        evidence: issue.evidence,
        status: "Open",
        submitted_at: fb.submitted_at,
      });
      issueMeta.push({ index, issue });
    });
  });

  const createdIssues = await bulkChunks(sr.entities.ExtractedIssue, issueRows);

  const feedbackRefById = Object.fromEntries(createdFeedback.map((fb) => [fb.id, fb.reference]));
  const ticketRows = [];
  createdIssues.forEach((issue, index) => {
    if (!issue.actionable || issue.priority_score < 55) return;
    if (index % 3 !== 0 && issue.severity !== "Critical" && issue.severity !== "High") return;
    const createdDays = 1 + ((index * 5) % 32);
    const state = index % 5;
    let status = "In Progress";
    let resolutionDate = "";
    let verification = "Pending";
    if (state === 0) {
      status = "Verified";
      resolutionDate = daysAgo(Math.max(0, createdDays - 3));
      verification = "Verified";
    } else if (state === 1) {
      status = "Resolved";
      resolutionDate = daysAgo(Math.max(0, createdDays - 2));
    } else if (state === 2) {
      status = "Assigned";
    } else if (state === 3) {
      status = "Escalated";
    }
    const overdue = status !== "Verified" && status !== "Resolved" && createdDays > 4;
    ticketRows.push({
      organization_id: org.id,
      ticket_number: `TKT-${config.key.slice(0, 2).toUpperCase()}-${String(100 + index).padStart(4, "0")}`,
      issue_id: issue.id,
      feedback_id: issue.feedback_id,
      feedback_reference: feedbackRefById[issue.feedback_id] || "",
      location_id: issue.location_id,
      department_id: issue.department_id,
      department_name: issue.department_name,
      title: `${issue.category}${issue.subcategory ? ` — ${issue.subcategory}` : ""}`,
      description: issue.evidence,
      category: issue.category,
      severity: issue.severity,
      priority_score: issue.priority_score,
      owner_email: "rahul.verma@demo.feedback360.ai",
      owner_name: "Rahul Verma",
      status,
      due_date: overdue ? daysAgo(2) : daysAgo(-3),
      created_at: daysAgo(createdDays),
      resolution_notes: resolutionDate ? "Corrective action completed and verified with the location team." : "",
      resolution_date: resolutionDate,
      verification_status: verification,
      recommended_action: issue.recommended_action,
      sla_hours: 48,
      created_by_name: "Priya Nair",
      history: [
        { at: daysAgo(createdDays), by: "AI engine", action: "Ticket created", note: "Auto-created from a high priority issue" },
        { at: daysAgo(createdDays, 2), by: "Priya Nair", action: "Assigned", note: "Assigned to the responsible department owner" },
      ],
    });
  });

  await bulkChunks(sr.entities.ActionTicket, ticketRows);

  const spikeFeedback = createdFeedback.slice(78, 86);
  await sr.entities.EmergingAlert.create({
    organization_id: org.id,
    location_id: locations[0].id,
    location_name: locations[0].name,
    department_id: departments.find((d) => d.name === taxonomy.categories.find((c) => c.name === spikeCategory)?.department)?.id || "",
    department_name: taxonomy.categories.find((c) => c.name === spikeCategory)?.department || "",
    category: spikeCategory,
    current_count: 24,
    baseline_rate: 3.5,
    change_percent: 586,
    severity: "Critical",
    confidence: 0.94,
    evidence_ids: spikeFeedback.map((f) => f.id),
    recommended_action: `Review the ${spikeCategory} reports from the last seven days with the responsible team and confirm the root cause.`,
    status: "Open",
    window_days: 7,
    detected_at: daysAgo(0, 4),
    note: "Weekly count 24 against a 3.5 baseline (demonstration alert).",
  });

  await bulkChunks(sr.entities.KnowledgeDocument, [
    {
      organization_id: org.id,
      title: config.domain === "retail" ? "Store escalation and refund policy" : "Student grievance and safeguarding procedure",
      doc_type: config.domain === "retail" ? "Retail policy" : "Grievance procedure",
      content:
        config.domain === "retail"
          ? "Any complaint involving expired stock must be verified on shelf within 4 hours. Refunds above ₹2,000 require store manager approval. Safety incidents must be logged and reported the same day."
          : "Confidential grievances must be routed only to the Authorized Grievance and Safeguarding Team. No disciplinary action is taken on the basis of an AI prediction alone; every case requires human verification.",
      department_id: departments[0].id,
      tags: ["policy", "escalation"],
      active: true,
      created_by_name: "Demo administrator",
    },
    {
      organization_id: org.id,
      title: config.domain === "retail" ? "Daily store opening checklist" : "Laboratory maintenance SOP",
      doc_type: "Standard operating procedure",
      content:
        config.domain === "retail"
          ? "Before opening: sweep all shelves for expired items, check cooling units, confirm billing counters are staffed, and clear emergency exits."
          : "Laboratory equipment must be inspected monthly, unsafe items quarantined immediately, and every repair request logged with the laboratory administration.",
      department_id: departments[1]?.id || departments[0].id,
      tags: ["sop", "maintenance"],
      active: true,
      created_by_name: "Demo administrator",
    },
  ]);

  await sr.entities.Notification.bulkCreate([
    {
      organization_id: org.id,
      user_email: user.email,
      type: "emerging_issue",
      title: `Emerging issue: ${spikeCategory} at ${locations[0].name}`,
      message: "24 complaints this week against a 3.5 baseline. Investigation required.",
      link: "/emerging",
      read: false,
      severity: "critical",
    },
    {
      organization_id: org.id,
      user_email: user.email,
      type: "weekly_report",
      title: "Weekly feedback digest is ready",
      message: "Your weekly summary across all locations has been generated.",
      link: "/reports",
      read: false,
      severity: "info",
    },
  ]);

  await sr.entities.User.update(user.id, {
    organization_id: org.id,
    organization_ids: [org.id],
  }).catch(() => null);

  return { orgId: org.id, name: org.name, feedback: createdFeedback.length, tickets: ticketRows.length };
}

export async function seedDemoOrganizations(db, user) {
  const sr = db.asServiceRole;
  const existing = await sr.entities.Organization.filter({ is_demo: true });
  const mine = await sr.entities.Membership.filter({ user_email: user.email, status: "active" });
  const myOrgIds = new Set(mine.map((m) => m.organization_id));
  const missing = existing.filter((org) => !myOrgIds.has(org.id));

  for (const org of missing) {
    await sr.entities.Membership.create({
      organization_id: org.id,
      user_id: user.id,
      user_email: user.email,
      full_name: user.full_name || user.email,
      role: "org_admin",
      status: "active",
      job_title: "Organization Administrator",
      location_ids: [],
      department_ids: [],
    }).catch(() => null);
    await sr.entities.Organization.update(org.id, {
      members: [...new Set([...(org.members || []), user.id])],
      admin_ids: [...new Set([...(org.admin_ids || []), user.id])],
    }).catch(() => null);
  }

  if (existing.length >= 2) {
    const ids = [...myOrgIds, ...existing.map((o) => o.id)];
    await sr.entities.User.update(user.id, {
      organization_id: user.organization_id || existing[0].id,
      organization_ids: [...new Set(ids)],
    }).catch(() => null);
    return { created: 0, organizations: existing.map((o) => ({ id: o.id, name: o.name })) };
  }

  const results = [];
  results.push(
    await seedOne(db, user, {
      key: "retail",
      name: "Saffron Retail Group",
      domain: "retail",
      type: "retail_chain",
      city: "Hyderabad",
      address: "Plot 14, Jubilee Hills, Hyderabad",
      email: "operations@saffronretail.demo",
      locations: RETAIL_LOCATIONS,
      templates: RETAIL_TEMPLATES,
    })
  );
  results.push(
    await seedOne(db, user, {
      key: "edu",
      name: "Demo Educational Institution",
      domain: "education",
      type: "college",
      city: "Hyderabad",
      address: "Sunrise Campus, Gachibowli, Hyderabad",
      email: "admin@demoedu.in",
      locations: EDUCATION_LOCATIONS,
      templates: EDUCATION_TEMPLATES,
    })
  );

  const allOrgs = await sr.entities.Organization.filter({ is_demo: true });
  await sr.entities.User.update(user.id, {
    organization_id: results[0].orgId,
    organization_ids: allOrgs.map((o) => o.id),
  }).catch(() => null);

  return { created: results.length, organizations: results };
}

export async function clearDemoData(db) {
  const sr = db.asServiceRole;
  const orgs = await sr.entities.Organization.filter({ is_demo: true });
  for (const org of orgs) {
    const scope = { organization_id: org.id };
    await sr.entities.Feedback.deleteMany(scope).catch(() => null);
    await sr.entities.ExtractedIssue.deleteMany(scope).catch(() => null);
    await sr.entities.ActionTicket.deleteMany(scope).catch(() => null);
    await sr.entities.TicketComment.deleteMany(scope).catch(() => null);
    await sr.entities.EmergingAlert.deleteMany(scope).catch(() => null);
    await sr.entities.KnowledgeDocument.deleteMany(scope).catch(() => null);
    await sr.entities.Notification.deleteMany(scope).catch(() => null);
    await sr.entities.AuditLog.deleteMany(scope).catch(() => null);
    await sr.entities.Report.deleteMany(scope).catch(() => null);
    await sr.entities.IssueCategory.deleteMany(scope).catch(() => null);
    await sr.entities.Department.deleteMany(scope).catch(() => null);
    await sr.entities.Location.deleteMany(scope).catch(() => null);
    await sr.entities.FeedbackSource.deleteMany(scope).catch(() => null);
    await sr.entities.Membership.deleteMany(scope).catch(() => null);
    await sr.entities.Organization.delete(org.id).catch(() => null);
  }
  return orgs.length;
}