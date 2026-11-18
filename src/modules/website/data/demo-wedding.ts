export type WeddingEvent = {
  id: string;
  title: string;
  date: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  ceremony: string;
  venue: string;
  address: string;
  description: string;
  attire: string;
  note: string;
};

export type WeddingImage = {
  src: string;
  alt: string;
  title: string;
  caption: string;
};

export const demoWedding = {
  slug: "aarav-riya",
  couple: "Aarav & Riya",
  bride: "Riya Kapoor",
  groom: "Aarav Kapoor",
  date: "2027-02-14",
  dateLabel: "14 February 2027",
  location: "Udaipur, Rajasthan",
  venue: "Jagmandir Island Palace",
  heroLine: "Together Forever",
  invitation: {
    title: "Aarav & Riya",
    copy: "We’re getting married! And we can’t imagine this special day of sacred vows, music, and eternal promises without you by our side.",
    hostLine: "The Kapoor and Sharma families request the pleasure of your company",
    location: "Jagmandir Island Palace · Udaipur, Rajasthan",
  },
  story: [
    {
      date: "November 2021",
      place: "Mumbai",
      title: "Marine Drive Monsoons",
      copy: "Sheltered from a sudden November drizzle over warm cutting chai. What began as a twenty-minute acquaintance stretched into four unforgettable hours debating Hindi cinema and architecture dreams.",
      note: "Where the sparks began",
    },
    {
      date: "December 2023",
      place: "Lake Como",
      title: "Midnight in Bellagio",
      copy: "Under quiet alpine silhouettes, Aarav brought out a heirloom solitaire handed down from his grandmother. As the midnight chimes drifted across the tranquil water, Riya whispered her yes.",
      note: "“Forever” became our vow",
    },
    {
      date: "February 2027",
      place: "Udaipur",
      title: "The Royal Mewar Union",
      copy: "Surrounded by our families, childhood friends, sacred Vedic chants, and the starlit ripples of Lake Pichola. We gather to take the seven holy pheras and step into eternity together.",
      note: "Our sacred union",
    },
  ],
  events: [
    {
      id: "mehendi",
      title: "Mehendi by the Lake",
      date: "2027-02-12",
      dateLabel: "12 February 2027",
      startTime: "16:00",
      endTime: "20:00",
      ceremony: "Ceremony I",
      venue: "Guava Garden Courtyard · The Leela Palace",
      address: "The Leela Palace, Udaipur, Rajasthan",
      description: "Intricate Marwari henna rituals, artisanal folk musicians, fresh coconut water under canopies, and soulful sitar recitals as the sun sets over the Aravalli hills.",
      attire: "Pastel Florals & Organza",
      note: "Mehfil & High Tea",
    },
    {
      id: "haldi",
      title: "Haldi & Phoolon Ki Holi",
      date: "2027-02-13",
      dateLabel: "13 February 2027",
      startTime: "10:00",
      endTime: "13:00",
      ceremony: "Ceremony II",
      venue: "Mewar Terrace · Lake Pichola Promenade",
      address: "Mewar Terrace, Udaipur, Rajasthan",
      description: "Fragrant yellow wild turmeric blessings, marigold petal showers, energetic live Rajasthani dhol beats, and artisanal chilled saffron thandai.",
      attire: "Ochre & Turmeric Silk",
      note: "Traditional Ghoomar Dance",
    },
    {
      id: "sangeet",
      title: "The Grand Sangeet Night",
      date: "2027-02-13",
      dateLabel: "13 February 2027",
      startTime: "19:30",
      endTime: "23:30",
      ceremony: "Ceremony III",
      venue: "Grand Ballroom & Starlit Courtyard",
      address: "The Leela Palace, Udaipur, Rajasthan",
      description: "Glamorous choreographed family face-offs under crystal chandeliers, signature cocktails crafted with Mewar botanicals, guest musical acts, and celebratory midnight dancing.",
      attire: "Velvet, Sequins & Royal Regalia",
      note: "Suggest a Track",
    },
    {
      id: "wedding",
      title: "Royal Wedding & Vedic Pheras",
      date: "2027-02-14",
      dateLabel: "14 February 2027",
      startTime: "10:30",
      endTime: "14:00",
      ceremony: "Sacred Vows",
      venue: "Lake Pichola Mandap Pavilion",
      address: "Lake Pichola Waterfront, Udaipur, Rajasthan",
      description: "Grand boat baraat procession gliding across Lake Pichola, sacred agni pheras at the waterfront mandap, exchange of fragrant jaimalas, Vedic chants, and eternal benediction.",
      attire: "Rajputana Ivory & Zari Gold",
      note: "Baraat Boat Departs 09:45 IST",
    },
    {
      id: "reception",
      title: "The Royal Reception Gala",
      date: "2027-02-14",
      dateLabel: "14 February 2027",
      startTime: "20:00",
      endTime: "23:30",
      ceremony: "Ceremony V",
      venue: "Jagmandir Island Palace · Royal Lawns",
      address: "Jagmandir Island Palace, Udaipur, Rajasthan",
      description: "Imperial reception toasts to the newlyweds, a seven-course royal Mewari feast curated by master chefs, string orchestra, and midnight fireworks shimmering over the water.",
      attire: "Black Tie & Royal Evening Velvet",
      note: "Fireworks at 22:30 IST",
    },
  ] satisfies WeddingEvent[],
  songs: [
    { title: "Gallan Goodiyaan", film: "Dil Dhadakne Do", suggestedBy: "Kabir Mehra", votes: 42 },
    { title: "London Thumakda", film: "Queen", suggestedBy: "Pooja C.", votes: 35 },
    { title: "Kala Chashma", film: "Baar Baar Dekho", suggestedBy: "Groom Squad", votes: 68 },
  ],
  gallery: [
    {
      src: "https://lh3.googleusercontent.com/aida-public/AB6AXuDzEwXK761O-bPkC5APxJxeH4uqjaZjFVvF-vFFEWL1pHgQdUHR1rz9rQyBl0zAB5l_4FJNZy6CAsbWLLIr43-ki5KocgTEzUg7qCQ1LTTDpmRNglEZ6Y9DkWz4RomSCO5V1aUM25TS44_pSdcjrj-OznldM6aqQPj4rzD0MX3eehHc19_EZ-c8AZZVPSyYf6bH1CLkhNF7OnTpZTjvAgnAYzUVV92s22YcvZSHNm_c",
      alt: "Bride and groom at sunrise on a palace terrace",
      title: "Lake Pichola Sunset",
      caption: "Bride and groom at the marble pavilion at dusk.",
    },
    {
      src: "https://lh3.googleusercontent.com/aida-public/AB6AXuCzScZUuKGDAq52q3eRUKRMJaYy4V0BoJOq__Vs9mE_lZbrW22vqaLKh4m5B8YM_BUYf13b91g3jYBuoqMe5PIQdYQphNLuJWPHWhmvKKOWSma7LAJi9zYrsNLx7xq30Ld_WC1dxD6djWh-fiy7xIVVsCxGjl1x05uAwciGBxcrhN6toNcX5YZCj-ecY60QAzTBbb84UAYyLHJZ5HIB7Rmfa0tS2tLQcqlm-1f6-aW7",
      alt: "Grand Indian royal Sangeet celebration in an illuminated palace courtyard",
      title: "Sangeet Courtyard Gala",
      caption: "Chandelier celebrations and live folk performances.",
    },
    {
      src: "https://lh3.googleusercontent.com/aida-public/AB6AXuCxyeTF3jVKksnX8FEKpvmREe82Vlu_crz_kWqz4iLXAH_293xXT1Zzz5Tv4D94S5G9w49zk00yQG8BpkxDxErAmxAsHaUXcRsZYbe9xkwL6BwPaffmflZuiNhOPDk0P_20T1W0At-1WWGpMinrb8vGRBN5RaUTnNj5HFKSSB3eH1fRsqK_TCrIOENfO7RjUsMgUpnrrv4uC101G1qm7shTExYjGr-wbi5vH3WGmbtG",
      alt: "Luxury letterpress wedding invitation suite, polki jewelry, and jasmine flowers",
      title: "Imperial Stationery & Jewels",
      caption: "Deckled letterpress paper, wax seals, and polki necklaces.",
    },
  ] satisfies WeddingImage[],
  venueStory:
    "Rising like an ivory mirage from the shimmering waters of Lake Pichola, Jagmandir Island Palace has hosted royal celebrations for centuries. Domed marble pavilions, elephant stone carvings, and tranquil mountain horizons frame our celebrations.",
  venueDetails: [
    { icon: "flight_takeoff", title: "Maharana Pratap Airport (UDR)", text: "45-minute private bridal chauffeur transfer to the jetty." },
    { icon: "sailing", title: "Private Shikara Ferries", text: "Dedicated boat shuttles depart every 15 minutes from Rameshwar Ghat." },
    { icon: "thermostat", title: "February Weather", text: "Pleasant days (24°C) with crisp starlit evenings (12°C). Pashmina shawls provided." },
  ],
  rsvpDeadline: "15 January 2027",
  conciergePhone: "+91 98200 12027",
} as const;

export type DemoWedding = typeof demoWedding;
