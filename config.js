const SUPABASE_URL =
    "https://pvertclggxegpqsqigww.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_9lPhFNxIFTWWgKATOTGbTQ_Emxef7GW";

window.cslDB = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

window.CSL_CONFIG = Object.freeze({
    siteName: "Cholakkulam Super League",
    shortName: "CSL",
    siteUrl: "https://cholakkulam-super-league.pages.dev",
    timezone: "Asia/Kolkata",
    defaultSeason: 11,
    minimumAge: 15,
    footballFormat: "7-a-side"
});
