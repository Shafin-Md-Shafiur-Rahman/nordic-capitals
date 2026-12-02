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

export type PlayerRole = "Batter" | "All-rounder" | "Bowler";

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
  { name: "Ashik E Alahi", role: "Batter", style: "Right-hand bat" },
  { name: "Sk Reedoy", role: "Batter", style: "Right-hand bat" },
  { name: "Md Osama", role: "Batter", style: "Right-hand bat" },
  { name: "Md Zihad Hossain", role: "Batter", style: "Right-hand bat" },
  { name: "Shamimul Islam", role: "Batter", style: "Right-hand bat", wicketkeeper: true },
  { name: "Rakibul Islam Rakib", role: "Batter", style: "Right-hand bat" },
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
  {
    when: "Summer 2026",
    title: "Finn-Bangla Cricket Tournament 2026",
    outcome: "Runner-up",
  },
  { when: "2026", title: "Friendly Tournament '26" },
];

export type NewsItem = { date: string; title: string; summary: string };

export const news: NewsItem[] = [
  {
    date: "30 November 2026",
    title: "Cricket moves indoors for winter",
    summary:
      "The squad is keeping its rhythm through the Finnish winter with indoor sessions until the outdoor season returns.",
  },
  {
    date: "28 November 2026",
    title: "Practice match against Helsinki Fighters",
    summary:
      "An indoor practice match against Helsinki Fighters at Myllypuro Halli on Sunday 29 November, starting at 20:00.",
  },
  {
    date: "November 2026",
    title: "Media partners for the 2027 season",
    summary:
      "Somoy News TV joins as official electronic media partner and Daily Jugantor as official multimedia partner.",
  },
  {
    date: "November 2026",
    title: "Kamrul Hasan joins the club",
    summary: "All-rounder Kamrul Hasan has officially joined Nordic Capitals.",
  },
  {
    date: "31 October 2026",
    title: "Managing Board 2027 announced",
    summary:
      "Md Santo Hossan continues as captain with Md Mahmudur Rahman as vice-captain, and the club named two club managers for 2027.",
  },
  {
    date: "29 October 2026",
    title: "Fall Soiree featured on Channel i",
    summary:
      "Channel i and Somoy TV covered the club's autumn celebration for audiences in Bangladesh.",
  },
  {
    date: "27 October 2026",
    title: "Proud Players 2026",
    summary: "Fifteen players were recognised for the performances that made the 2026 season.",
  },
  {
    date: "26 October 2026",
    title: "Nordic Fall Soiree",
    summary:
      "Members and families came together on 25 October for an evening of colours, culture and a gala dinner.",
  },
  {
    date: "13 October 2026",
    title: "Annual General Meeting 2026",
    summary: "Members met for the 2026 Annual General Meeting.",
  },
  {
    date: "31 July 2026",
    title: "Runner-up at Finn-Bangla 2026",
    summary:
      "Nordic Capitals finished as runner-up at the Finn-Bangla Cricket Tournament 2026, in the club's first season.",
  },
];

export const partners = [
  { name: "Somoy News TV", role: "Official electronic media partner" },
  { name: "Daily Jugantor", role: "Official multimedia partner" },
] as const;
