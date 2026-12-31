export interface VtiProductSpec {
  product: string;
  sizeRangeMm: string;
  pressureClass: string;
  notes?: string;
}

export interface VtiOffice {
  title: string;
  entity: string;
  address: string;
  phone: string;
  email: string;
}

export interface VtiSenderProfile {
  id: 's_jalan' | 'sneha' | 'general';
  name: string;
  title: string;
  entity: string;
  phone: string;
  email: string;
  tagline: string;
  signature: string;
}

export interface VtiEmailTemplate {
  id: 'vendor_india' | 'international_uae' | 'dealership_invite' | 'project_followup';
  name: string;
  description: string;
  defaultSender: VtiSenderProfile['id'];
  defaultSubject: string;
  buildBody: (ctx: {
    recipientName: string;
    companyName: string;
    customNote: string;
    includeProfilePdf: boolean;
    includeCataloguePdf: boolean;
    profileUrl: string;
    catalogueUrl: string;
    sender: VtiSenderProfile;
  }) => string;
}

export const VTI_ASSETS = {
  companyProfilePdf: '/assets/aistudio/Company_Profile_-_VTI_GROUP__74158889.pdf',
  companyProfileLabel: 'VTI Group Company Profile (24 Pages, PDF)',
  cataloguePdf: '/assets/aistudio/66_pages_catalogue_compressed_21c4cdfe.pdf',
  catalogueLabel: 'Valve Tech Industries Product Catalogue (66 Pages, PDF)',
  website: 'https://www.vtivalves.com',
  websiteDisplay: 'www.vtivalves.com',
};

export const VTI_OVERVIEW = {
  groupName: 'VTI Group',
  indiaEntity: 'Valve Tech Industries',
  uaeEntity: 'Valves Olin Trading LLC',
  founded: '2008 (Manufacturing started 2012)',
  uaeFounded: 'June 2023',
  employees: 162,
  teamBreakdown: [
    { role: 'Quality Team', count: 30 },
    { role: 'Design Team', count: 10 },
    { role: 'Production Team', count: 54 },
    { role: 'Sales Team', count: 12 },
  ],
  tagline: 'Engineering a Green Energy Future',
  promise: 'Our belief is in trust and service to client round the clock.',
  headline:
    'EIL & ENI approved manufacturer of industrial valves, pipes, fittings, flanges, and pressure vessels serving India and global markets.',
  summary:
    'Established in 2008 by Mr. Sandeep Drolia, VTI Group operates integrated manufacturing units at Taloja MIDC, Navi Mumbai (45 mins from JNPT Port, 15 mins from Navi Mumbai International Airport), a 127-acre expansion site in Kachchh, Gujarat, and an international trading arm (Valves Olin Trading LLC) in Dubai, UAE. Every valve passes rigorous in-house chemical, physical, and hydraulic QAP testing with 4 semi-automatic overlay welding stations.',
  leadership: [
    {
      name: 'Mr. Sandeep Drolia',
      title: 'Founder & CMD',
      detail: 'Engineer and entrepreneur leading VTI Group growth across valves, steel manufacturing, and renewable energy.',
    },
    {
      name: 'Ms. Leelavati Gowda',
      title: 'Director – Operations (VTI) & MD (Valves Olin Trading LLC)',
      detail: 'Leads operations, strategic planning, and international partnerships across India and Middle East markets.',
    },
    {
      name: 'Mr. S. Jalan',
      title: 'Director – Marketing',
      detail: '+91-9830878248 · shankey@vtivalves.com',
    },
    {
      name: 'Ms. Sneha Zade',
      title: 'International Sales & Vendor Registration (UAE / India)',
      detail: '+971-568808896 / +91-8668933725 · sneha@vtivalves.com',
    },
  ],
  factoryAreas: [
    { label: 'Plot No. L-35, L-36, L-44', area: '2,510 Sq Mtr', location: 'Taloja MIDC, Navi Mumbai' },
    { label: 'Plot No. L-30', area: '1,200 Sq Mtr', location: 'Taloja MIDC, Navi Mumbai' },
    { label: 'Plot No. L-41', area: '610 Sq Mtr', location: 'Taloja MIDC, Navi Mumbai' },
    { label: 'Plot No. L-63', area: '8,000 Sq Mtr', location: 'Taloja MIDC, Navi Mumbai' },
    { label: 'Kachchh Expansion Site', area: '127 Acres (513,951 Sq Mtr)', location: 'Gujarat, India' },
  ],
  weldingCapabilities: [
    'SMAW Welding',
    'TIG (GTAW) Welding Machines',
    'MIG (GMAW) Welding Machines',
    'FCAW Welding',
    '4 Semi-Automatic Overlay Welding Stations (In-House)',
  ],
  keyStrengths: [
    {
      title: 'Fastest Delivery',
      description: 'Industry-leading delivery timelines for custom valves up to 4.6 mtr (4600 mm) supported by multi-foundry partnerships.',
    },
    {
      title: 'Quality & 12/18-Month Warranty',
      description: 'In-house chemical, physical, and hydraulic test labs ensuring full QAP compliance backed by a 12/18-month warranty.',
    },
    {
      title: 'Competitive Pricing',
      description: 'Lean manufacturing overheads delivering best-value pricing for critical service and large-diameter valves.',
    },
    {
      title: '24/7 Customer Service',
      description: 'Dedicated service team resolving technical and commercial queries within 24 hours across India, UAE, and exports.',
    },
  ],
};

export const VTI_PRODUCTS: VtiProductSpec[] = [
  { product: 'Butterfly Valve', sizeRangeMm: '25 mm to 4600 mm', pressureClass: 'PN10–PN40 / Class 150–900', notes: 'Wafer, Lug, Double Flange, Double & Triple Offset' },
  { product: 'Globe Valve', sizeRangeMm: '15 mm to 600 mm (up to 800 mm cat.)', pressureClass: 'Class 150 to 2500', notes: 'Cast & Forged Steel, Bolted & Pressure Seal Bonnet' },
  { product: 'Gate Valve', sizeRangeMm: '15 mm to 2200 mm', pressureClass: 'Class 150 to 2500', notes: 'OS&Y, Flexible/Solid Wedge, API 600 / 602 / 6D' },
  { product: 'Ball Valve', sizeRangeMm: '10 mm to 1200 mm', pressureClass: 'Class 150 to 2500', notes: 'Floating, Trunnion Mounted, Top Entry, Fire Safe API 607' },
  { product: 'Dual Plate Check Valve', sizeRangeMm: '50 mm to 2200 mm', pressureClass: 'Class 150 to 900', notes: 'API 594 / API 598, Retainerless Wafer/Lug/Flanged' },
  { product: 'Swing Check Valve', sizeRangeMm: '15 mm to 1000 mm', pressureClass: 'Class 150 to 2500', notes: 'BS 1868, Tilting Disc & Forged Lift Check options' },
  { product: 'Strainer', sizeRangeMm: '15 mm to 900 mm', pressureClass: 'As per requirement' },
  { product: 'Plug Valve', sizeRangeMm: '15 mm to 500 mm', pressureClass: 'Class 150 to 900', notes: 'PTFE Sleeved, Cavity-Free, Fire Safe' },
  { product: 'Goggle Valve', sizeRangeMm: '300 mm to 3800 mm', pressureClass: 'As per requirement' },
  { product: 'Fabrication Valve', sizeRangeMm: 'Up to 4.6 mtr (4600 mm)', pressureClass: 'Custom engineered' },
  { product: 'Pipe', sizeRangeMm: 'As per requirement', pressureClass: 'Industrial grades' },
  { product: 'Fittings', sizeRangeMm: 'As per requirement', pressureClass: 'Industrial grades' },
  { product: 'Flanges', sizeRangeMm: 'As per requirement', pressureClass: 'ANSI / DIN / BS' },
  { product: 'Pressure Vessels', sizeRangeMm: 'As per requirement', pressureClass: 'Custom fabricated' },
];

export const VTI_CERTIFICATIONS = [
  'ISO 9001, 14001 & 45001 (TÜV Austria)',
  'PED / CE Certification (TÜV Rheinland)',
  'IBR (Indian Boiler Regulations)',
  'BIS (Bureau of Indian Standards)',
  'Fire Safe Certificate (API 607)',
  'MPCB Compliance',
];

export const VTI_APPROVALS = [
  'EIL (Engineers India Ltd)',
  'ENI Iraq B.V.',
  'QatarEnergy LNG',
  'HPCL',
  'BPCL',
  'GAIL',
  'IOCL',
  'ONGC',
  'NPCIL',
  'SAIL (IISCO, BSP, DSP, Bokaro)',
  'BHEL',
  'PDIL',
  'MECON',
  'WAPCOS',
  'CET',
  'SMS India Pvt Ltd',
  'Danieli Corus (DC)',
  'Paul Wurth (PW)',
  'Resonance Energy',
  'Narmada Valley Development Authority',
  'Jindal Group',
  'Thyssenkrupp',
];

export const VTI_KEY_CLIENTS = [
  'JSW Steel', 'Jindal Steel & Power', 'Essar', 'IndianOil', 'Bharat Petroleum', 'HPCL',
  'ONGC', 'Thermax', 'GAIL', 'SAIL', 'ADNOC', 'Reliance', 'Tata Steel', 'Vedanta',
  'NPCIL', 'NTPC', 'Linde', 'Al Masaood Energy', 'Bajaj Energy', 'ArcelorMittal',
  'NAFFCO', 'Posco Maharashtra', 'ENI', 'Bristol', 'Dalmia Bharat Sugar', 'Target',
  'Score', 'QatarEnergy', 'Voltas Beko', 'RINL Vizag Steel', 'India Power', 'Punj Lloyd',
  'Asahi India Glass', 'Ador', 'Effwa',
];

export const VTI_OFFICES: VtiOffice[] = [
  {
    title: 'Corporate Office',
    entity: 'Valve Tech Industries',
    address: 'Kajal Heritage, Office No. 2, 3 & 4, Sector-12D, Plot No. 2A, Koparkhairane, Navi Mumbai – 400709, India',
    phone: '+91-9115752520 / +91-9830878248',
    email: 'contact@vtivalves.com',
  },
  {
    title: 'Manufacturing Plant',
    entity: 'Valve Tech Industries',
    address: 'Plot No. L-35 / 36 / 44 / 41 / 30 / 63, Taloja MIDC, Taluka Panvel, Dist. Raigad, Navi Mumbai – 410208, India',
    phone: '+91-9115717371',
    email: 'contact@vtivalves.com',
  },
  {
    title: 'International Branch',
    entity: 'Valves Olin Trading LLC',
    address: 'Office No. 21, Ground Floor, RAG Global Business Hub, Al Hilal Bank Building, Al Nahda St, Al Qusais, Dubai, UAE – 237951',
    phone: '+971-568808896',
    email: 'sneha@vtivalves.com',
  },
];

export const VTI_REGIONAL_OFFICES = [
  'Mumbai', 'Pune', 'Hyderabad', 'Bangalore', 'Delhi NCR', 'Ahmedabad', 'Chennai',
];

export const VTI_SENDERS: VtiSenderProfile[] = [
  {
    id: 's_jalan',
    name: 'S. Jalan',
    title: 'Director – Marketing',
    entity: 'Valve Tech Industries | Valves Olin Trading LLC',
    phone: '+91-9830878248',
    email: 'shankey@vtivalves.com',
    tagline: 'Engineering a Green Energy Future',
    signature: [
      'Regards,',
      'S. Jalan',
      'Director – Marketing | VTI Group',
      'Phone: +91-9830878248 | Email: shankey@vtivalves.com',
      'India Plant: Valve Tech Industries, Plot L-35/36/44, Taloja MIDC, Navi Mumbai – 410208',
      'UAE Branch: Valves Olin Trading LLC, Office 21, RAG Global Business Hub, Al Qusais, Dubai',
      'Web: www.vtivalves.com | "Our belief is in trust and service to client round the clock."',
    ].join('\n'),
  },
  {
    id: 'sneha',
    name: 'Ms. Sneha Zade',
    title: 'International Sales & Vendor Registration',
    entity: 'Valves Olin Trading LLC (Dubai, UAE) | Valve Tech Industries (India)',
    phone: '+971-568808896 / +91-8668933725',
    email: 'sneha@vtivalves.com',
    tagline: 'Engineering a Green Energy Future',
    signature: [
      'Warm regards,',
      'Ms. Sneha Zade',
      'Valves Olin Trading LLC (Dubai, UAE) | Valve Tech Industries (India)',
      'Phone: +971-568808896 (UAE) | +91-8668933725 (India) | +966-535179496 (KSA)',
      'Email: sneha@vtivalves.com | Web: www.vtivalves.com',
    ].join('\n'),
  },
  {
    id: 'general',
    name: 'VTI Sales Team',
    title: 'Valve Tech Industries',
    entity: 'VTI Group',
    phone: '+91-9115717371 / +971-568808896',
    email: 'contact@vtivalves.com',
    tagline: 'Engineering a Green Energy Future',
    signature: [
      'Best regards,',
      'VTI Group Sales & Vendor Development Team',
      'Valve Tech Industries (India) | Valves Olin Trading LLC (Dubai, UAE)',
      'Phone: +91-9115717371 | +971-568808896 | Email: contact@vtivalves.com',
      'Web: www.vtivalves.com',
    ].join('\n'),
  },
];

function formatAttachmentsBlock(
  includeProfilePdf: boolean,
  includeCataloguePdf: boolean,
  profileUrl: string,
  catalogueUrl: string
) {
  const lines: string[] = [];
  if (includeProfilePdf) {
    lines.push(`• Company Profile (24 pages, PDF): ${profileUrl}`);
  }
  if (includeCataloguePdf) {
    lines.push(`• Product Catalogue (66 pages, PDF): ${catalogueUrl}`);
  }
  if (lines.length === 0) return '';
  return `\nCompany Profile & Catalogue Links:\n${lines.join('\n')}\n`;
}

export const VTI_EMAIL_TEMPLATES: VtiEmailTemplate[] = [
  {
    id: 'vendor_india',
    name: 'Vendor Registration & Company Intro (India)',
    description: 'Full VTI Group introduction with approvals, certifications, and manufacturing range for Indian EPCs, PSUs & industries.',
    defaultSender: 's_jalan',
    defaultSubject: 'Introduction & Vendor Registration Request – VTI Group (Valve Tech Industries)',
    buildBody: ({ recipientName, companyName, customNote, includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl, sender }) => `Dear ${recipientName || 'Sir/Madam'},

Greetings from VTI Group!

We would like to express our keen interest in registering our company as an approved supplier/vendor with ${companyName || 'your esteemed organization'}. We are an EIL & ENI approved manufacturer of Industrial Valves operating as "Valve Tech Industries" (Taloja MIDC, Navi Mumbai, India) and "Valves Olin Trading LLC" (Dubai, UAE).

Manufacturing & Product Range:
• Butterfly Valve: 25 mm to 4600 mm
• Gate Valve: 15 mm to 2200 mm
• Dual Plate Check Valve: 50 mm to 2200 mm
• Ball Valve: 10 mm to 1200 mm
• Globe Valve: 15 mm to 600 mm
• Swing Check Valve: 15 mm to 1000 mm
• Strainer: 15 mm to 900 mm | Plug Valve: 15 mm to 500 mm
• Goggle Valve: 300 mm to 3800 mm | Fabrication Valves up to 4.6 mtr
• Pipes, Fittings, Flanges & Pressure Vessels

Certifications & Key Approvals:
• ISO 9001, 14001 & 45001 (TÜV Austria) | PED / CE (TÜV Rheinland) | IBR | BIS | Fire Safe | MPCB
• Approved by EIL, ENI Iraq B.V., QatarEnergy LNG, HPCL, BPCL, GAIL, IOCL, ONGC, NPCIL, SAIL (IISCO, BSP, DSP, Bokaro), BHEL, PDIL, MECON, WAPCOS, CET, SMS India, Danieli Corus, Paul Wurth, Jindal Group, and Thyssenkrupp.
• Proven track record in critical services including Hydrogen and Oxygen valves for refineries, petrochemicals, and steel plants.
${customNote ? `\n${customNote.trim()}\n` : ''}${formatAttachmentsBlock(includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl)}
We warmly invite your team to visit our manufacturing facility in Taloja MIDC, Navi Mumbai, and look forward to building a strong, mutually beneficial partnership.

${sender.signature}`,
  },
  {
    id: 'international_uae',
    name: 'International / Middle East Intro (Valves Olin LLC)',
    description: 'Tailored for GCC, Iraq, Qatar, UAE & export EPCs and contractors through Valves Olin Trading LLC.',
    defaultSender: 'sneha',
    defaultSubject: 'Supplier Introduction – Valves Olin Trading LLC (Dubai) / VTI Group',
    buildBody: ({ recipientName, companyName, customNote, includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl, sender }) => `Dear ${recipientName || 'Sir/Madam'},

Greetings from VTI Group!

I hope this message finds you well. We are pleased to introduce Valves Olin Trading LLC (Dubai, UAE), the international trading arm of VTI Group, backed by our integrated manufacturing unit Valve Tech Industries in Navi Mumbai, India (45 minutes from JNPT Port).

We would like to register as an approved valve supplier with ${companyName || 'your organization'} for your upcoming industrial, energy, water, and oil & gas requirements.

Key Highlights:
• EIL, ENI Iraq B.V. & QatarEnergy LNG approved manufacturer
• ISO 9001, 14001, 45001 (TÜV Austria), PED/CE (TÜV Rheinland), Fire Safe, IBR & BIS certified
• Full range: Butterfly (25–4600 mm), Gate (15–2200 mm), Ball (10–1200 mm), Globe (15–600 mm), Dual Plate & Swing Check Valves, Plug Valves, Goggle Valves (300–3800 mm), Strainers, Pipes, Fittings, Flanges & Pressure Vessels
• Critical service expertise: Hydrogen, Oxygen, Petrochemical, Power, Water & Steel applications
• Fast delivery timelines backed by a 12/18-month warranty and 24/7 support
${customNote ? `\n${customNote.trim()}\n` : ''}${formatAttachmentsBlock(includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl)}
Please share your vendor registration requirements or any current valve enquiries—we would be delighted to quote and support your projects.

${sender.signature}`,
  },
  {
    id: 'dealership_invite',
    name: 'Channel Partner / Dealership Introduction',
    description: 'Outreach mail for qualified dealer prospects across Indian states and territories.',
    defaultSender: 's_jalan',
    defaultSubject: 'Authorized Dealership Partnership Opportunity – VTI Group (Valve Tech Industries)',
    buildBody: ({ recipientName, companyName, customNote, includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl, sender }) => `Dear ${recipientName || 'Sir/Madam'},

Greetings from VTI Group (Valve Tech Industries)!

We are expanding our authorized dealership and channel partner network across India and were impressed by ${companyName || 'your organization'}'s presence in industrial fluid control and project supplies.

Why Partner with VTI Group:
• 16+ years of manufacturing heritage (est. 2008) with 162+ team members across Taloja MIDC, Navi Mumbai and a 127-acre expansion site in Kachchh, Gujarat
• Broad portfolio: Butterfly (up to 4600 mm), Gate, Globe, Ball, Check, Plug, Goggle & Fabricated Valves, Strainers, Pipes, Fittings, Flanges & Pressure Vessels
• Strong approvals across PSUs, EPCs & consultants: EIL, IOCL, BPCL, HPCL, GAIL, ONGC, NPCIL, SAIL, BHEL, MECON, PDIL, Jindal & Thyssenkrupp
• Fast deliveries, competitive dealer margins, dedicated technical/design engineering support, and 24/7 service backing
${customNote ? `\n${customNote.trim()}\n` : ''}${formatAttachmentsBlock(includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl)}
Could we schedule a brief 20-minute introductory call or visit to discuss territory opportunities, product coverage, and dealership terms?

${sender.signature}`,
  },
  {
    id: 'project_followup',
    name: 'Project / Critical Service Enquiry Follow-Up',
    description: 'Concise follow-up highlighting Hydrogen/Oxygen/large-diameter capabilities and inviting RFQs.',
    defaultSender: 's_jalan',
    defaultSubject: 'VTI Group Valve Solutions – Project Enquiry & Technical Submittal',
    buildBody: ({ recipientName, companyName, customNote, includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl, sender }) => `Dear ${recipientName || 'Sir/Madam'},

Greetings from VTI Group!

Following up regarding valve requirements for ${companyName || 'your upcoming project'}. Valve Tech Industries (India) and Valves Olin Trading LLC (Dubai) offer custom-engineered industrial valves up to 4600 mm, tested in-house to full QAP requirements with API, BS, ANSI, DIN, ISO, IBR, and CE/PED compliance.

We have delivered critical Hydrogen, Oxygen, Water, Steel, Power, and Oil & Gas packages for HPCL, BPCL, IOCL, SAIL, NTPC, NPCIL, Jindal, Reliance, Tata Steel, ADNOC, ENI, and QatarEnergy.
${customNote ? `\n${customNote.trim()}\n` : ''}${formatAttachmentsBlock(includeProfilePdf, includeCataloguePdf, profileUrl, catalogueUrl)}
Please share your BOQ, datasheets, or RFQ schedule so our engineering and commercial team can submit a competitive techno-commercial proposal promptly.

${sender.signature}`,
  },
];

export function sanitizePhoneForWhatsApp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildGmailComposeUrl(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const qs = new URLSearchParams();
  qs.set('view', 'cm');
  qs.set('fs', '1');
  if (params.to) qs.set('to', params.to);
  if (params.cc) qs.set('cc', params.cc);
  qs.set('su', params.subject);
  qs.set('body', params.body);
  return `https://mail.google.com/mail/?${qs.toString()}`;
}

export function buildMailtoUrl(params: {
  to: string;
  cc?: string;
  subject: string;
  body: string;
}): string {
  const parts: string[] = [];
  if (params.cc) parts.push(`cc=${encodeURIComponent(params.cc)}`);
  parts.push(`subject=${encodeURIComponent(params.subject)}`);
  parts.push(`body=${encodeURIComponent(params.body)}`);
  return `mailto:${encodeURIComponent(params.to || '')}?${parts.join('&')}`;
}
