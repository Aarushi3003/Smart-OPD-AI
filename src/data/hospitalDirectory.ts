export interface DepartmentInfo {
  name: string;
  code: string;
  wing: string;
  floor: string;
  consultationRooms: string;
  opdHours: string;
  hourlyCapacity: number;
  extension: string;
  overview: string;
  registrationTip: string;
}

export const HOSPITAL_INFO = {
  name: "Aarogya Multispeciality Hospital",
  shortName: "Aarogya Multispeciality",
  opdHours: "Monday – Saturday, 09:00 AM – 04:00 PM",
  registrationCounters: "Ground Floor Main Atrium (Counters 1–4)",
  helpdeskPhone: "+91-172-400-8800 (Ext. 101 / 102)",
  appointmentDeskPhone: "+91-172-400-8815 (Ext. 115)",
  emergencyDeskNote:
    "For urgent symptoms, chest pain, breathlessness, or trauma, proceed directly to the Ground Floor Emergency & Trauma Triage Desk (24×7).",
  documentsToCarry: [
    "Government Photo ID (Aadhaar / Driving Licence / Passport) for synthetic demo verification",
    "Previous OPD slip or diagnostic reports (if follow-up visit)",
    "Scheduled appointment confirmation code or Visit ID (for pre-booked slots)",
  ],
};

export const DEPARTMENT_DIRECTORY: DepartmentInfo[] = [
  {
    name: "General Medicine",
    code: "GM",
    wing: "Block A — Central OPD Wing",
    floor: "Ground Floor",
    consultationRooms: "Rooms 101 – 104",
    opdHours: "09:00 AM – 04:00 PM",
    hourlyCapacity: 5,
    extension: "Ext. 201",
    overview:
      "Primary outpatient consultations for general fever, routine health check-ups, chronic lifestyle follow-ups, and initial specialist referrals.",
    registrationTip:
      "Peak congestion typically occurs between 10:30 AM and 01:00 PM. Afternoon slots (02:00 PM – 03:30 PM) have shorter wait times.",
  },
  {
    name: "Orthopaedics",
    code: "OR",
    wing: "Block B — Musculoskeletal Wing",
    floor: "1st Floor",
    consultationRooms: "Rooms 201 – 203",
    opdHours: "09:00 AM – 04:00 PM",
    hourlyCapacity: 4,
    extension: "Ext. 208",
    overview:
      "Outpatient care for bone, joint, spine, fracture follow-ups, and mobility rehabilitation coordination.",
    registrationTip:
      "Bring prior X-ray/MRI films if available. Morning walk-in surges often extend waiting times around 11:00 AM – 12:30 PM.",
  },
  {
    name: "Paediatrics",
    code: "PD",
    wing: "Block A — Child & Family Wing",
    floor: "1st Floor",
    consultationRooms: "Rooms 210 – 212",
    opdHours: "09:00 AM – 04:00 PM",
    hourlyCapacity: 4,
    extension: "Ext. 214",
    overview:
      "Outpatient clinic for infants, children, and adolescents including growth checks and routine immunisation desk guidance.",
    registrationTip:
      "Carry the child's vaccination card for faster registration counter processing.",
  },
  {
    name: "Gynaecology",
    code: "GY",
    wing: "Block C — Women's Health Wing",
    floor: "2nd Floor",
    consultationRooms: "Rooms 301 – 302",
    opdHours: "09:00 AM – 04:00 PM",
    hourlyCapacity: 4,
    extension: "Ext. 220",
    overview:
      "Women's outpatient services, antenatal follow-up scheduling, and routine gynaecological consultations.",
    registrationTip:
      "Pre-booked appointments receive priority check-in within +/- 15 minutes of the scheduled slot.",
  },
  {
    name: "Dermatology",
    code: "DM",
    wing: "Block C — Speciality Wing",
    floor: "2nd Floor",
    consultationRooms: "Rooms 306 – 307",
    opdHours: "09:00 AM – 04:00 PM",
    hourlyCapacity: 4,
    extension: "Ext. 226",
    overview:
      "Outpatient skin, hair, and allergy consultations with streamlined average consultation durations.",
    registrationTip:
      "Typically maintains low waiting times across both morning and afternoon sessions.",
  },
];

export const SUPPORTED_LANGUAGES = [
  "English",
  "Hindi (हिन्दी)",
  "Punjabi (ਪੰਜਾਬੀ)",
  "Tamil (தமிழ்)",
  "Bengali (বাংলা)",
  "Marathi (मराठी)",
];
