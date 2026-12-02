// Club content for the public site, taken from the club's Facebook page
// (facebook.com/nordic.capitals) in December 2026. Post texts are summarised, not copied.

export const club = {
  name: "Nordic Capitals",
  intro:
    "A cricket family from Finland's Bangladeshi community. We play with passion, respect the game and grow together through cricket.",
  foundedLabel: "26 February 2026",
  email: "nordiccapitals@gmail.com",
  facebook: "https://www.facebook.com/nordic.capitals",
  motto: ["One team", "One dream", "One journey"],
  hashtag: "#WeAreCapitals",
} as const;

export const honours = [
  {
    title: "Runner-up",
    event: "Finn-Bangla Cricket Tournament 2026",
    season: "Summer 2026",
  },
] as const;

export type PlayerRole = "Batsman" | "All-rounder" | "Bowler";

export type Player = {
  name: string;
  role: PlayerRole;
  style: string;
  wicketkeeper?: boolean;
  leadership?: "Captain" | "Vice-captain";
};

// From the "Proud Players 2026" album.
export const squad: Player[] = [
  { name: "Md Santo Hossan", role: "Bowler", style: "Right-arm fast", leadership: "Captain" },
  {
    name: "Md Mahmudur Rahman Mehedi",
    role: "All-rounder",
    style: "Left-hand bat, right-arm fast",
    leadership: "Vice-captain",
  },
  { name: "Ashik E Alahi", role: "Batsman", style: "Right-hand bat" },
  { name: "Sk Reedoy", role: "Batsman", style: "Right-hand bat" },
  { name: "Md Osama", role: "Batsman", style: "Right-hand bat" },
  { name: "Md Zihad Hossain", role: "Batsman", style: "Right-hand bat" },
  { name: "Shamimul Islam", role: "Batsman", style: "Right-hand bat", wicketkeeper: true },
  { name: "Rakibul Islam Rakib", role: "Batsman", style: "Right-hand bat" },
  { name: "Mahbubun Nabi Shakil", role: "All-rounder", style: "Right-handed" },
  { name: "Md Sumon", role: "All-rounder", style: "Right-handed" },
  { name: "Tonmoy Roy Tonu", role: "All-rounder", style: "Right-handed" },
  { name: "Md Forkan", role: "All-rounder", style: "Right-handed", wicketkeeper: true },
  { name: "Sohel Rana", role: "Bowler", style: "Left-arm fast" },
  { name: "Faysal Ahmmed Shakil", role: "Bowler", style: "Right-arm fast" },
  { name: "Antor Shyam", role: "Bowler", style: "Right-arm fast" },
];

export const newSignings = [
  { name: "Kamrul Hasan", role: "All-rounder", season: "2027 season" },
] as const;

// From the "Managing Board 2027" album and posts.
export const board = [
  { role: "President", names: ["Shafiur Rahaman Shafin"] },
  { role: "Vice President, Admin", names: ["Mohiuddin Modhu"] },
  { role: "Vice President, Cricket Operations", names: ["Mahmudur Rahman Mehedi"] },
  { role: "Vice President, Logistics", names: ["Faysal Ahmmed Shakil"] },
  { role: "Vice President, Finance", names: ["Md Ahsan Khan Shanto"] },
  { role: "Vice President, Discipline", names: ["Md Jobaer Hossain Jobaer"] },
  { role: "Captain", names: ["Md Santo Hossan"] },
  { role: "Vice-captain", names: ["Md Mahmudur Rahman"] },
  { role: "Club Managers", names: ["Mahbub Nabi Shakil", "Ashik E Alahi"] },
  {
    role: "Event Managers",
    names: ["Mohammad Al Amin Hossain", "Md Abdullah Al Zayed", "Md Jobaer Hossain"],
  },
  { role: "Adviser", names: ["Hassan Aqib Sium"] },
] as const;

export type Match = {
  when: string;
  title: string;
  opponent?: string;
  venue?: string;
  outcome?: string;
};

// Matches the page has posted about. Upcoming 2027 fixtures haven't been announced yet.
export const fixtures: Match[] = [];

export const results: Match[] = [
  {
    when: "Sun 29 Nov 2026, 20:00",
    title: "Indoor practice match",
    opponent: "Helsinki Fighters",
    venue: "Myllypuro Halli",
  },
  { when: "2026", title: "Friendly Tournament '26" },
];

// Club news is in the database (news_posts) and published from the dashboard.

export const partners = [
  { name: "Somoy News TV", role: "Official electronic media partner" },
  { name: "Daily Jugantor", role: "Official multimedia partner" },
] as const;
