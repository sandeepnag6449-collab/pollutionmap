window.AI_ENGINE = (function () {
  const KEY_STORAGE = "nagarsetu_gemini_key";

  const CATEGORY_RULES = [
    {
      category: "Overflowing Dustbins",
      department: "Solid Waste Management",
      keywords: [
        "dustbin", "bin", "overflowing bin", "garbage bin", "trash can",
        "डस्टबिन", "कूड़ेदान", "कूड़ादान", "डब्बा", "भरकर", "बिन"
      ]
    },
    {
      category: "Garbage Collection",
      department: "Solid Waste Management",
      keywords: [
        "garbage", "trash", "waste", "rubbish", "litter", "collection van", "sweeping",
        "कचरा", "कूड़ा", "गंदगी", "सफाई", "कचरा गाड़ी", "बदबू", "kachra", "kooda"
      ]
    },
    {
      category: "Drainage & Waterlogging",
      department: "Storm Water & Drainage",
      keywords: [
        "drain", "drainage", "waterlogging", "flood", "sewer", "sewage", "stagnant", "manhole", "clogged",
        "नाली", "नाला", "जलभराव", "पानी भरा", "सीवर", "गंदा पानी", "ओवरफ्लो", "जाम", "naali", "sewer"
      ]
    },
    {
      category: "Roads & Potholes",
      department: "Public Works & Roads (PWD)",
      keywords: [
        "pothole", "road", "street", "asphalt", "broken road", "crater", "footpath", "skid", "traffic",
        "सड़क", "गड्ढा", "गड्ढे", "रास्ता", "टूटी सड़क", "रोड", "फुटपाथ", "gaddha", "sadak"
      ]
    },
    {
      category: "Public Toilet Maintenance",
      department: "Sanitation & Public Health",
      keywords: [
        "toilet", "washroom", "restroom", "urinal", "lavatory", "sulabh",
        "शौचालय", "टॉयलेट", "सुलभ", "पेशाबघर", "बाथरूम", "shauchalaya"
      ]
    },
    {
      category: "Irregular Water Supply",
      department: "Water Supply & Jal Board",
      keywords: [
        "water supply", "no water", "tap", "drinking water", "pipeline", "low pressure", "contaminated water", "jal board",
        "पानी नहीं", "पेयजल", "नल", "जल आपूर्ति", "टंकी", "पाइपलाइन", "कम दबाव", "सप्लाई", "paani", "water"
      ]
    }
  ];

  const CRITICAL_CUES = [
    "hospital", "school", "accident", "injured", "sewage", "contaminated", "dirty water", "36 hours", "two days", "2 days", "3 days", "4 days",
    "अस्पताल", "स्कूल", "दुर्घटना", "गंदा पानी", "बच्चों", "बीमारी", "दो दिनों", "घुटनों तक", "करंट"
  ];

  const HIGH_CUES = [
    "main road", "junction", "market", "station", "bus stand", "elderly", "stink", "foul smell", "locked", "broken",
    "मुख्य सड़क", "बाजार", "मार्केट", "स्टेशन", "बस स्टैंड", "बुजुर्गों", "बदबू", "टूटे", "परेशानी"
  ];

  function getApiKey() {
    try {
      return sessionStorage.getItem(KEY_STORAGE) || "";
    } catch {
      return "";
    }
  }

  function setApiKey(key) {
    try {
      if (key && key.trim()) {
        sessionStorage.setItem(KEY_STORAGE, key.trim());
      } else {
        sessionStorage.removeItem(KEY_STORAGE);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function detectLanguage(text) {
    return /[\u0900-\u097F]/.test(text) ? "hi" : "en";
  }

  function extractLocation(text, explicitLocation) {
    if (explicitLocation && explicitLocation.trim().length > 2) {
      return explicitLocation.trim();
    }
    const patterns = [
      /(?:ward|वार्ड)\s*(?:no\.?|नंबर)?\s*\d+[^,.।]*/i,
      /(?:sector|सेक्टर)\s*[a-z0-9-]+[^,.।]*/i,
      /(?:block|ब्लॉक)\s*[a-z0-9-]+[^,.।]*/i,
      /(?:near|at|in)\s+([A-Z][a-zA-Z0-9\s]{3,32})/,
      /([^\s,.।]+(?:\s+[^\s,.।]+){0,2}\s+(?:रोड|मार्ग|कॉलोनी|नगर|बाजार|मोहल्ले|स्कूल|अस्पताल))/
    ];
    for (const re of patterns) {
      const m = text.match(re);
      if (m) {
        return (m[1] || m[0]).trim();
      }
    }
    return "Ward / Locality (Pending Geo-Verification)";
  }

  function localAnalyze({ text, location, hasPhoto }) {
    const lower = text.toLowerCase();
    const language = detectLanguage(text);

    let bestRule = {
      category: "Garbage Collection",
      department: "Municipal General Helpdesk",
      score: 0,
      matches: []
    };

    for (const rule of CATEGORY_RULES) {
      const matches = rule.keywords.filter((kw) => lower.includes(kw.toLowerCase()));
      if (matches.length > bestRule.score) {
        bestRule = {
          category: rule.category,
          department: rule.department,
          score: matches.length,
          matches
        };
      }
    }

    if (bestRule.score === 0) {
      bestRule.category = "General Civic Issue";
      bestRule.department = "Municipal General Helpdesk";
    }

    const critHits = CRITICAL_CUES.filter((kw) => lower.includes(kw.toLowerCase()));
    const highHits = HIGH_CUES.filter((kw) => lower.includes(kw.toLowerCase()));

    let urgency = "Medium";
    let sla = "Within 24 hours";
    if (critHits.length >= 1 || (highHits.length >= 2 && bestRule.score >= 2)) {
      urgency = "Critical";
      sla = "Within 4 hours";
    } else if (highHits.length >= 1 || hasPhoto) {
      urgency = "High";
      sla = "Within 12 hours";
    } else if (bestRule.score === 0) {
      urgency = "Low";
      sla = "Within 48 hours";
    }

    const detectedLocation = extractLocation(text, location);
    const signals = Array.from(new Set([...bestRule.matches, ...critHits, ...highHits])).slice(0, 6);
    if (hasPhoto) signals.push("Photo attached");

    const reasoningParts = [];
    if (bestRule.matches.length) {
      reasoningParts.push(`Matched ${bestRule.category} keywords (${bestRule.matches.slice(0, 3).join(", ")}).`);
    } else {
      reasoningParts.push("No specific category keyword matched; routed to Municipal General Helpdesk for manual review.");
    }
    if (critHits.length) {
      reasoningParts.push(`Escalated to Critical due to sensitive/health/safety impact (${critHits.slice(0, 2).join(", ")}).`);
    } else if (highHits.length) {
      reasoningParts.push(`Elevated to High priority due to public-area impact (${highHits.slice(0, 2).join(", ")}).`);
    }
    if (hasPhoto) {
      reasoningParts.push("Photo evidence attached for faster field verification.");
    }

    return {
      language,
      category: bestRule.category,
      department: bestRule.department,
      urgency,
      sla,
      detectedLocation,
      reasoning: reasoningParts.join(" "),
      signals,
      aiSource: "Local NLP Fallback"
    };
  }

  async function geminiAnalyze({ text, location, hasPhoto }, apiKey) {
    const prompt = `You are a municipal civic grievance triage AI for an Indian city.
Analyze the following citizen complaint (which may be in Hindi, English, or Hinglish) and return ONLY valid JSON with these exact keys:
- "language": "hi" or "en"
- "category": one of ["Garbage Collection", "Drainage & Waterlogging", "Overflowing Dustbins", "Roads & Potholes", "Public Toilet Maintenance", "Irregular Water Supply", "General Civic Issue"]
- "department": one of ["Solid Waste Management", "Storm Water & Drainage", "Public Works & Roads (PWD)", "Sanitation & Public Health", "Water Supply & Jal Board", "Municipal General Helpdesk"]
- "urgency": one of ["Critical", "High", "Medium", "Low"]
- "sla": e.g. "Within 4 hours", "Within 12 hours", "Within 24 hours", "Within 48 hours"
- "detectedLocation": concise extracted location/ward/landmark string
- "reasoning": 1-2 sentences explaining classification and urgency
- "signals": array of 2-5 short extracted keywords/phrases

User-provided location field: "${location || "None"}"
Photo attached: ${hasPhoto ? "Yes" : "No"}
Complaint text: """${text}"""`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json"
        }
      })
    });

    if (!resp.ok) {
      throw new Error(`Gemini API HTTP ${resp.status}`);
    }

    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = JSON.parse(rawText);

    return {
      language: parsed.language === "hi" ? "hi" : "en",
      category: parsed.category || "General Civic Issue",
      department: parsed.department || "Municipal General Helpdesk",
      urgency: ["Critical", "High", "Medium", "Low"].includes(parsed.urgency) ? parsed.urgency : "Medium",
      sla: parsed.sla || "Within 24 hours",
      detectedLocation: parsed.detectedLocation || extractLocation(text, location),
      reasoning: parsed.reasoning || "Classified by Gemini AI.",
      signals: Array.isArray(parsed.signals) ? parsed.signals.slice(0, 6) : [],
      aiSource: "Live Gemini AI"
    };
  }

  async function analyzeComplaint(payload) {
    const apiKey = getApiKey();
    if (apiKey) {
      try {
        return await geminiAnalyze(payload, apiKey);
      } catch (err) {
        const fallback = localAnalyze(payload);
        fallback.reasoning = `Gemini API unavailable (${err.message}); used Local NLP Fallback. ` + fallback.reasoning;
        return fallback;
      }
    }
    return localAnalyze(payload);
  }

  function generateCitizenStatusUpdate(complaint, uiLang) {
    const lang = uiLang === "hi" ? "hi" : "en";
    const status = complaint.status;

    if (lang === "hi") {
      const statusMap = {
        Registered: `आपकी शिकायत (${complaint.id}) सफलतापूर्वक दर्ज हो गई है और इसे ${complaint.department} को भेजा गया है।`,
        Assigned: `आपकी शिकायत ${complaint.department} के अधिकारी को सौंप दी गई है। ${complaint.urgency} प्राथमिकता के अनुसार ${complaint.sla} में कार्रवाई अपेक्षित है।`,
        "In Progress": `${complaint.department} की फील्ड टीम ${complaint.location} पर समस्या (${complaint.category}) के समाधान के लिए कार्य कर रही है।`,
        Resolved: `आपकी शिकायत (${complaint.id}) का समाधान ${complaint.department} द्वारा पूरा कर दिया गया है। यदि समस्या बनी रहे, तो आप नई शिकायत दर्ज कर सकते हैं।`
      };
      const note = complaint.authorityNote ? ` ताज़ा अपडेट: ${complaint.authorityNote}` : "";
      return (statusMap[status] || statusMap.Registered) + note;
    }

    const statusMapEn = {
      Registered: `Your complaint (${complaint.id}) has been logged and routed to ${complaint.department} for review.`,
      Assigned: `Your case is assigned to an officer in ${complaint.department}. Based on ${complaint.urgency} priority, initial action is expected ${complaint.sla.toLowerCase()}.`,
      "In Progress": `A field team from ${complaint.department} is actively working on your ${complaint.category.toLowerCase()} report at ${complaint.location}.`,
      Resolved: `Your complaint (${complaint.id}) has been marked Resolved by ${complaint.department}. Thank you for helping keep your city clean and safe.`
    };
    const noteEn = complaint.authorityNote ? ` Latest official note: ${complaint.authorityNote}` : "";
    return (statusMapEn[status] || statusMapEn.Registered) + noteEn;
  }

  return {
    getApiKey,
    setApiKey,
    analyzeComplaint,
    generateCitizenStatusUpdate
  };
})();
