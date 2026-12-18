window.CIVIC_DATA = (function () {
  const STORAGE_KEY = "nagarsetu_complaints_v1";

  const CATEGORIES = [
    "Garbage Collection",
    "Drainage & Waterlogging",
    "Overflowing Dustbins",
    "Roads & Potholes",
    "Public Toilet Maintenance",
    "Irregular Water Supply"
  ];

  const DEPARTMENTS = [
    "Solid Waste Management",
    "Storm Water & Drainage",
    "Public Works & Roads (PWD)",
    "Sanitation & Public Health",
    "Water Supply & Jal Board",
    "Municipal General Helpdesk"
  ];

  const QUICK_SAMPLES = {
    "hi-drainage": {
      name: "सुनीता देवी",
      phone: "9811223344",
      location: "वार्ड 12, गांधी स्कूल के पास, लाजपत नगर",
      text: "बारिश के बाद नाली जाम होने से गांधी स्कूल के बाहर घुटनों तक गंदा पानी भर गया है। बच्चों और बुजुर्गों को निकलने में बहुत परेशानी हो रही है और बदबू फैल रही है।"
    },
    "en-pothole": {
      name: "Rohan Mehta",
      phone: "9822334455",
      location: "Sector 14 Main Road, Near Metro Pillar 22",
      text: "There is a deep dangerous pothole on Sector 14 Main Road near Metro Pillar 22. Two-wheelers are skidding at night and traffic is backing up."
    },
    "hi-garbage": {
      name: "राजेश वर्मा",
      phone: "9899001122",
      location: "वार्ड 7, शास्त्री पार्क गली नंबर 3",
      text: "हमारे मोहल्ले में पिछले 4 दिनों से कचरा गाड़ी नहीं आई है। सड़क किनारे कूड़े का ढेर लग गया है और आवारा पशु कचरा फैला रहे हैं।"
    },
    "en-water": {
      name: "Priya Nair",
      phone: "9845012345",
      location: "Block C, Indirapuram",
      text: "No municipal water supply in Block C Indirapuram for the past 36 hours. Pressure was low earlier and now taps are completely dry."
    },
    "hi-toilet": {
      name: "अमित कुमार",
      phone: "9711445566",
      location: "बस स्टैंड के पास, सदर बाजार",
      text: "सदर बाजार बस स्टैंड के पास सार्वजनिक शौचालय में पानी नहीं है और सफाई बिल्कुल नहीं हुई है। दरवाजे भी टूटे हुए हैं।"
    }
  };

  const SEED_COMPLAINTS = [
    {
      id: "NGR-2026-1001",
      citizenName: "मीरा जोशी",
      phone: "9810011223",
      location: "Ward 8, Near District Hospital",
      text: "अस्पताल के मुख्य गेट के बाहर नाली ओवरफ्लो हो रही है और जलभराव से मरीजों को आने-जाने में दिक्कत हो रही है।",
      language: "hi",
      category: "Drainage & Waterlogging",
      department: "Storm Water & Drainage",
      urgency: "Critical",
      status: "In Progress",
      sla: "Within 4 hours",
      reasoning: "Detected drainage blockage & waterlogging near a hospital entrance; elevated to Critical priority.",
      signals: ["नाली", "ओवरफ्लो", "जलभराव", "अस्पताल"],
      authorityNote: "Desilting suction tanker dispatched to District Hospital gate.",
      createdAt: "2026-12-18T08:15:00.000Z",
      updatedAt: "2026-12-18T10:30:00.000Z",
      aiSource: "Demo Seed"
    },
    {
      id: "NGR-2026-1002",
      citizenName: "Vikram Malhotra",
      phone: "9820198201",
      location: "MG Road Junction, Ward 4",
      text: "Large pothole and broken road surface at MG Road Junction causing severe traffic congestion and bike accidents.",
      language: "en",
      category: "Roads & Potholes",
      department: "Public Works & Roads (PWD)",
      urgency: "High",
      status: "Assigned",
      sla: "Within 24 hours",
      reasoning: "Road hazard on major junction with accident risk; routed to PWD.",
      signals: ["pothole", "broken road", "accidents", "MG Road"],
      authorityNote: "Assigned to Ward 4 Junior Engineer for cold-mix patching.",
      createdAt: "2026-12-18T09:05:00.000Z",
      updatedAt: "2026-12-18T09:40:00.000Z",
      aiSource: "Demo Seed"
    },
    {
      id: "NGR-2026-1003",
      citizenName: "अनीता गुप्ता",
      phone: "9871234560",
      location: "Sector 11 Market, Ward 11",
      text: "मार्केट के कोने पर रखा बड़ा डस्टबिन पूरा भरकर बाहर बह रहा है, कचरा सड़क पर फैल रहा है।",
      language: "hi",
      category: "Overflowing Dustbins",
      department: "Solid Waste Management",
      urgency: "Medium",
      status: "Registered",
      sla: "Within 24 hours",
      reasoning: "Overflowing public dustbin reported in commercial market area.",
      signals: ["डस्टबिन", "भरकर", "कचरा", "Market"],
      authorityNote: "Queued for afternoon compactor van route.",
      createdAt: "2026-12-18T11:20:00.000Z",
      updatedAt: "2026-12-18T11:20:00.000Z",
      aiSource: "Demo Seed"
    },
    {
      id: "NGR-2026-1004",
      citizenName: "Karan Bedi",
      phone: "9818877665",
      location: "Nehru Colony, Lane 5",
      text: "Door-to-door garbage collection van has not visited Nehru Colony Lane 5 for 3 days.",
      language: "en",
      category: "Garbage Collection",
      department: "Solid Waste Management",
      urgency: "Medium",
      status: "Resolved",
      sla: "Within 24 hours",
      reasoning: "Missed residential garbage collection route.",
      signals: ["garbage collection", "3 days", "Nehru Colony"],
      authorityNote: "Sanitation team cleared accumulated waste and restored daily pickup.",
      createdAt: "2026-12-17T07:45:00.000Z",
      updatedAt: "2026-12-18T08:00:00.000Z",
      aiSource: "Demo Seed"
    },
    {
      id: "NGR-2026-1005",
      citizenName: "Farhan Ali",
      phone: "9891122334",
      location: "Railway Station Road, Ward 2",
      text: "Public toilet near Railway Station gate 2 is locked and dirty, causing hardship to commuters.",
      language: "en",
      category: "Public Toilet Maintenance",
      department: "Sanitation & Public Health",
      urgency: "High",
      status: "In Progress",
      sla: "Within 12 hours",
      reasoning: "High-footfall public toilet maintenance issue near railway station.",
      signals: ["public toilet", "dirty", "Railway Station"],
      authorityNote: "Sanitation supervisor deployed for deep cleaning and water tank refill.",
      createdAt: "2026-12-18T06:50:00.000Z",
      updatedAt: "2026-12-18T10:15:00.000Z",
      aiSource: "Demo Seed"
    },
    {
      id: "NGR-2026-1006",
      citizenName: "गीता शर्मा",
      phone: "9910203040",
      location: "वार्ड 15, शिवपुरी कॉलोनी",
      text: "शिवपुरी कॉलोनी में पिछले दो दिनों से सुबह का पानी नहीं आ रहा है और सप्लाई में गंदा पानी आया था।",
      language: "hi",
      category: "Irregular Water Supply",
      department: "Water Supply & Jal Board",
      urgency: "Critical",
      status: "Assigned",
      sla: "Within 4 hours",
      reasoning: "No water supply for 2 days with contamination report; high public health urgency.",
      signals: ["पानी नहीं", "गंदा पानी", "दो दिनों", "वार्ड 15"],
      authorityNote: "Jal Board pipeline inspection team assigned to check valve and contamination.",
      createdAt: "2026-12-18T07:30:00.000Z",
      updatedAt: "2026-12-18T09:10:00.000Z",
      aiSource: "Demo Seed"
    }
  ];

  function loadComplaints() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_COMPLAINTS));
        return structuredClone(SEED_COMPLAINTS);
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length ? parsed : structuredClone(SEED_COMPLAINTS);
    } catch {
      return structuredClone(SEED_COMPLAINTS);
    }
  }

  function saveComplaints(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }

  function resetComplaints() {
    const fresh = structuredClone(SEED_COMPLAINTS);
    saveComplaints(fresh);
    return fresh;
  }

  function generateComplaintId(existingList) {
    const nums = existingList
      .map((c) => {
        const match = String(c.id).match(/(\d+)$/);
        return match ? parseInt(match[1], 10) : 1000;
      })
      .filter((n) => !Number.isNaN(n));
    const nextNum = (nums.length ? Math.max(...nums) : 1000) + 1;
    return `NGR-2026-${nextNum}`;
  }

  return {
    CATEGORIES,
    DEPARTMENTS,
    QUICK_SAMPLES,
    loadComplaints,
    saveComplaints,
    resetComplaints,
    generateComplaintId
  };
})();
