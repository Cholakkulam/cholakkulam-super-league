
"use strict";

/* =========================================
   CHOLAKKULAM SUPER LEAGUE
   PUBLIC WEBSITE APPLICATION
========================================= */

const DB = window.cslDB;

const $ = id => document.getElementById(id);

const state = {
    seasons: [],
    seasonId: null,
    route: "home",
    requestId: 0
};

const titles = {
    dashboard: "Dashboard",
    seasons: "Seasons",
    teams: "Teams",
    players: "Players",
    fixtures: "Fixtures",
    live: "Live Scores",
    standings: "Points Table",
    statistics: "Player Statistics",
    auction: "Auction",
    registration: "Registration",
    cards: "Player Cards",
    transfers: "Transfers",
    awards: "Awards",
    gallery: "Gallery",
    news: "News",
    committee: "Committee",
    rules: "Rules & Regulations",
    about: "About CSL",
    team: "Team Profile",
    player: "Player Profile",
    match: "Match Details",
    album: "Gallery Album"
};


/* SECURITY HELPERS */

function esc(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );
}

function safeURL(value) {
    try {
        const url = new URL(value);

        return url.protocol === "https:"
            ? esc(url.href)
            : "";

    } catch {
        return "";
    }
}

function icon(name) {
    return `<i data-lucide="${esc(name)}"></i>`;
}

function refreshIcons() {
    window.lucide?.createIcons();
}

function image(url, className, fallback) {
    const src = safeURL(url);

    if (!src) {
        return `
            <div class="${esc(className)}"
                 style="display:grid;place-items:center;
                        color:var(--gold)">
                ${icon(fallback)}
            </div>
        `;
    }

    return `
        <img src="${src}"
             class="${esc(className)}"
             alt=""
             loading="lazy"
             referrerpolicy="no-referrer">
    `;
}

function number(value) {
    if (value === null || value === undefined) {
        return "—";
    }

    return Number(value).toLocaleString("en-IN");
}

function date(value) {
    if (!value) return "To be announced";

    const d = new Date(value);

    if (Number.isNaN(d.getTime())) return "—";

    return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function currentSeason() {
    return state.seasons.find(
        s => String(s.id) === String(state.seasonId)
    );
}


/* DATABASE HELPERS */

async function query(table, options = {}) {

    if (!DB) {
        throw new Error("Database connection unavailable");
    }

    let request = DB.from(table).select(
        options.columns || "*"
    );

    if (options.season && state.seasonId) {
        request = request.eq(
            "season_id",
            state.seasonId
        );
    }

    if (options.filters) {
        for (const [key, value] of Object.entries(
            options.filters
        )) {
            request = request.eq(key, value);
        }
    }

    if (options.order) {
        request = request.order(
            options.order,
            { ascending: options.ascending !== false }
        );
    }

    if (options.limit) {
        request = request.limit(options.limit);
    }

    const { data, error } = await request;

    if (error) throw error;

    return data || [];
}


/* COMMON COMPONENTS */

function empty(message = "No records available yet.") {
    return `
        <div class="empty-state">
            ${icon("inbox")}
            <h3>No Data Available</h3>
            <p>${esc(message)}</p>
        </div>
    `;
}

function pending(message) {
    return `
        <div class="coming-soon">
            ${icon("construction")}
            <h3>Coming Soon</h3>
            <p>${esc(message)}</p>
        </div>
    `;
}

function grid(items, className = "card-grid") {
    return items.length
        ? `<div class="${className}">
               ${items.join("")}
           </div>`
        : empty();
}

function table(headers, rows) {

    if (!rows.length) return empty();

    return `
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        ${headers.map(h =>
                            `<th>${esc(h)}</th>`
                        ).join("")}
                    </tr>
                </thead>
                <tbody>
                    ${rows.map(row => `
                        <tr>
                            ${row.map(cell =>
                                `<td>${cell}</td>`
                            ).join("")}
                        </tr>
                    `).join("")}
                </tbody>
            </table>
        </div>
    `;
}

function section(title, content) {
    return `
        <div class="section-heading">
            <h2>${esc(title)}</h2>
        </div>
        ${content}
    `;
}

function stat(label, value) {
    return `
        <div class="stat-card">
            <div class="stat-label">
                ${esc(label)}
            </div>
            <div class="stat-value">
                ${esc(number(value))}
            </div>
        </div>
    `;
}

function badge(value) {
    return `<span class="badge">${esc(value)}</span>`;
}

function playerLink(code, name) {
    return `
        <a href="#player/${encodeURIComponent(code)}">
            ${esc(name)}
        </a>
    `;
}


/* SIDE MENU */

function setMenu(open) {

    $("sideMenu").hidden = !open;
    $("menuOverlay").hidden = !open;

    $("menuToggle").setAttribute(
        "aria-expanded",
        String(open)
    );

    document.body.style.overflow =
        open ? "hidden" : "";

    if (open) {
        $("menuClose").focus();
    }
}

function setupMenu() {

    $("menuToggle").addEventListener(
        "click", () => setMenu(true)
    );

    $("menuClose").addEventListener(
        "click", () => setMenu(false)
    );

    $("menuOverlay").addEventListener(
        "click", () => setMenu(false)
    );

    $("sideMenu").querySelectorAll("a")
        .forEach(link => {
            link.addEventListener(
                "click", () => setMenu(false)
            );
        });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            setMenu(false);
        }
    });
}


/* SEASON MANAGEMENT */

async function loadSeasons() {

    state.seasons = await query("seasons", {
        order: "season_number",
        ascending: false
    });

    const preferred =
        state.seasons.find(s =>
            s.season_number ===
            window.CSL_CONFIG?.defaultSeason
        )
        || state.seasons[0];

    state.seasonId = preferred?.id ?? null;

    updateSeasonSelector();
    updateHero();
}

function seasonOptions() {

    if (!state.seasons.length) {
        return '<option value="">No seasons available</option>';
    }

    return state.seasons.map(s => `
        <option value="${esc(s.id)}"
            ${String(s.id) === String(state.seasonId)
                ? "selected" : ""}>
            ${esc(s.season_name)}
        </option>
    `).join("");
}

function updateSeasonSelector() {
    $("seasonSelect").innerHTML = seasonOptions();
}

function updateHero() {

    const s = currentSeason();

    $("heroSeason").textContent =
        s ? `SEASON ${s.season_number}` : "CSL";

    $("seasonStatus").textContent =
        s ? `${s.status} Season`
          : "CHOLAKKULAM SUPER LEAGUE";

    $("heroDescription").textContent =
        s?.description || "One Community. One Game.";
}

function selectSeason(id) {

    state.seasonId = id;

    updateSeasonSelector();
    updateHero();
    navigate();
}

function renderFilters(route) {

    const excluded = [
        "seasons", "about", "player",
        "match", "album", "team"
    ];

    $("pageFilters").innerHTML =
        excluded.includes(route)
        ? ""
        : `
            <label for="innerSeasonSelect">
                Season
            </label>
            <select id="innerSeasonSelect">
                ${seasonOptions()}
            </select>
        `;

    $("innerSeasonSelect")?.addEventListener(
        "change",
        e => selectSeason(e.target.value)
    );
}


/* MATCH COMPONENT */

function matchCard(m) {

    const score =
        m.home_score == null || m.away_score == null
        ? "VS"
        : `${number(m.home_score)} : ${number(m.away_score)}`;

    return `
        <a href="#match/${esc(m.match_id)}"
           class="match-card"
           style="display:block">

            <div class="match-header">
                <span>${esc(m.stage)}</span>
                ${badge(m.match_status)}
            </div>

            <div class="match-teams">

                <div class="match-team">
                    ${image(
                        m.home_team_logo,
                        "team-logo",
                        "shield"
                    )}
                    ${esc(m.home_team_name)}
                </div>

                <div class="match-score">
                    ${esc(score)}
                </div>

                <div class="match-team">
                    ${image(
                        m.away_team_logo,
                        "team-logo",
                        "shield"
                    )}
                    ${esc(m.away_team_name)}
                </div>

            </div>

            <div class="match-footer">
                ${esc(date(m.scheduled_at))}
                ${m.venue ? ` · ${esc(m.venue)}` : ""}
                ${m.match_minute != null
                    ? ` · ${esc(m.match_minute)}′`
                    : ""}
            </div>

        </a>
    `;
}


/* HOME PAGE */

async function loadHome(requestId) {

    const [matches, news] = await Promise.all([
        query("public_matches", {
            season: true,
            order: "match_number"
        }),
        query("public_news", {
            order: "published_at",
            ascending: false,
            limit: 3
        })
    ]);

    if (requestId !== state.requestId) return;

    const live = matches.filter(m =>
        ["Live", "Half Time"].includes(m.match_status)
    );

    $("liveMatchSection").hidden = !live.length;

    $("liveMatchList").innerHTML =
        live.map(matchCard).join("");

    $("latestNewsSection").hidden = !news.length;

    $("latestNewsList").innerHTML =
        news.map(newsCard).join("");

    refreshIcons();
}


/* DASHBOARD */

async function loadDashboard() {

    const [teams, players, matches, standings] =
        await Promise.all([

            query("team_wallets", {
                season: true
            }),

            query("public_season_players", {
                season: true
            }),

            query("public_matches", {
                season: true,
                order: "match_number"
            }),

            query("public_standings", {
                season: true,
                order: "position"
            })

        ]);

    const completed = matches.filter(
        m => m.match_status === "Completed"
    );

    const upcoming = matches.filter(
        m => m.match_status === "Scheduled"
    );

    return `
        <div class="stats-grid">
            ${stat("Teams", teams.length)}
            ${stat("Public Players", players.length)}
            ${stat("Total Matches", matches.length)}
            ${stat("Completed Matches", completed.length)}
        </div>

        ${section(
            "Points Table",
            standingsTable(standings)
        )}

        ${section(
            "Upcoming Matches",
            upcoming.length
                ? upcoming.slice(0, 3)
                    .map(matchCard).join("")
                : empty("No upcoming fixtures.")
        )}
    `;
}


/* SEASONS */

async function loadSeasonPage() {

    return grid(
        state.seasons.map(s => `
            <a class="season-card"
               href="#dashboard"
               data-season-id="${esc(s.id)}">

                ${image(
                    s.logo_url,
                    "team-logo",
                    "calendar-days"
                )}

                <h3>${esc(s.season_name)}</h3>
                <p>${esc(s.year)}</p>

                ${badge(s.status)}

                <p>${esc(s.description || "")}</p>

            </a>
        `),
        "season-grid"
    );
}


/* TEAMS */

async function loadTeams() {

    const rows = await query("team_wallets", {
        season: true,
        order: "team_name"
    });

    return grid(rows.map(t => `
        <a class="team-card"
           href="#team/${esc(t.team_id)}">

            ${image(
                t.logo_url,
                "team-logo",
                "shield"
            )}

            <h3>${esc(t.team_name)}</h3>

            <p>Manager: ${esc(t.manager_name || "—")}</p>

            <p>Budget: ${number(t.team_budget)}</p>

            <p>Balance: ${number(t.remaining_balance)}</p>

        </a>
    `), "team-grid");
}

async function loadTeam(id) {

    const [teams, wallets, players] =
        await Promise.all([

            query("teams", {
                filters: { id }
            }),

            query("team_wallets", {
                season: true,
                filters: { team_id: id }
            }),

            query("public_season_players", {
                season: true,
                filters: { team_id: id }
            })

        ]);

    const t = teams[0];
    const w = wallets[0];

    if (!t) return empty("Team not found.");

    return `
        <div class="team-card">

            ${image(
                t.logo_url,
                "team-logo",
                "shield"
            )}

            <h3>${esc(t.team_name)}</h3>

            <p>Founder: ${esc(t.founder_name || "—")}</p>

            <p>Manager: ${esc(w?.manager_name || "—")}</p>

            <p>${esc(t.description || "")}</p>

        </div>

        ${w ? `
            <div class="stats-grid">
                ${stat("Budget", w.team_budget)}
                ${stat("Amount Spent", w.amount_spent)}
                ${stat("Balance", w.remaining_balance)}
            </div>
        ` : ""}

        ${section(
            "Squad",
            grid(players.map(playerCard), "player-grid")
        )}
    `;
}


/* PLAYERS */

function playerCard(p) {

    return `
        <a class="player-card"
           data-search="${esc(
               `${p.full_name} ${p.player_code} ${p.team_name || ""}`
                   .toLowerCase()
           )}"
           href="#player/${encodeURIComponent(p.player_code)}">

            ${image(
                p.photo_url,
                "player-photo",
                "user-round"
            )}

            <h3>${esc(p.full_name)}</h3>

            <p>${esc(p.player_code)}</p>

            <p>${esc(p.playing_position || "—")}</p>

            <p>${esc(p.team_name || "")}</p>

        </a>
    `;
}

async function loadPlayers() {

    const rows = await query(
        state.seasonId
            ? "public_season_players"
            : "public_players",
        {
            season: Boolean(state.seasonId),
            order: "full_name"
        }
    );

    return `
        <input id="playerSearch"
               type="search"
               placeholder="Search players..."
               aria-label="Search players"
               style="width:100%">

        ${grid(rows.map(playerCard), "player-grid")}
    `;
}

async function loadPlayer(code) {

    const [profiles, history, auctions, career] =
        await Promise.all([

            query("public_player_profiles", {
                filters: { player_code: code }
            }),

            query("public_player_stats", {
                filters: { player_code: code },
                order: "season_number",
                ascending: false
            }),

            query("public_auctions", {
                filters: { player_code: code },
                order: "season_number",
                ascending: false
            }),

            query("public_career_stats", {
                filters: { player_code: code }
            })

        ]);

    const p = profiles[0];
    const c = career[0];

    if (!p) return empty("Player profile unavailable.");

    return `
        <div class="player-card">

            ${image(
                p.photo_url,
                "profile-photo",
                "user-round"
            )}

            <h3>${esc(p.full_name)}</h3>

            ${badge(p.player_code)}

            <p>${esc(p.playing_position || "—")}</p>

        </div>

        ${c ? `
            <div class="stats-grid">
                ${stat("Seasons", c.total_seasons)}
                ${stat("Recorded Matches", c.total_matches)}
                ${stat("Recorded Goals", c.total_goals)}
                ${stat("Recorded Assists", c.total_assists)}
                ${stat("Yellow Cards", c.total_yellow_cards)}
                ${stat("Red Cards", c.total_red_cards)}
            </div>
        ` : ""}

        ${section("Season History", table(
            ["Season", "Team", "Goals", "Assists"],
            history.map(h => [
                esc(h.season_name),
                esc(h.team_name || "—"),
                number(h.goals),
                number(h.assists)
            ])
        ))}

        ${section("Auction History", table(
            ["Season", "Team", "Market Value", "Price"],
            auctions.map(a => [
                esc(a.season_name),
                esc(a.team_name || "—"),
                number(a.market_value),
                number(a.auction_price)
            ])
        ))}
    `;
}


/* FIXTURES AND LIVE SCORES */

async function loadFixtures(liveOnly = false) {

    let rows = await query("public_matches", {
        season: true,
        order: "match_number"
    });

    if (liveOnly) {
        rows = rows.filter(m =>
            ["Live", "Half Time"].includes(m.match_status)
        );
    }

    return rows.length
        ? rows.map(matchCard).join("")
        : empty(liveOnly
            ? "No live matches at the moment."
            : "Fixtures have not been added yet.");
}

async function loadMatch(id) {

    const [matches, lineups, events] =
        await Promise.all([

            query("public_matches", {
                filters: { match_id: id }
            }),

            query("public_match_lineups", {
                filters: { match_id: id }
            }),

            query("public_match_events", {
                filters: { match_id: id },
                order: "match_minute"
            })

        ]);

    const m = matches[0];

    if (!m) return empty("Match not found.");

    return `
        ${matchCard(m)}

        ${section("Match Events", table(
            ["Minute", "Player", "Event", "Assist"],
            events.map(e => [
                esc(e.match_minute ?? "—"),
                playerLink(e.player_code, e.player_name),
                esc(e.event_type),
                esc(e.assist_player_name || "—")
            ])
        ))}

        ${section("Lineups", table(
            ["Team", "Player", "Role"],
            lineups.map(l => [
                esc(l.team_name),
                playerLink(l.player_code, l.full_name),
                esc(l.lineup_role)
            ])
        ))}

        <div class="content-card">
            <h3>Match Summary</h3>
            <p>${esc(m.summary || "Not available yet.")}</p>
            <p>Man of the Match:
                ${esc(m.man_of_match || "—")}
            </p>
        </div>
    `;
}


/* POINTS TABLE */

function standingsTable(rows) {

    return table(
        ["#", "Team", "P", "W", "D", "L",
         "GF", "GA", "GD", "Pts"],

        rows.map(r => [
            number(r.position),

            `<a href="#team/${esc(r.team_id)}">
                ${esc(r.team_name)}
             </a>`,

            number(r.played),
            number(r.won),
            number(r.drawn),
            number(r.lost),
            number(r.goals_for),
            number(r.goals_against),
            number(r.goal_difference),

            `<strong class="points">
                ${number(r.points)}
             </strong>`
        ])
    );
}

async function loadStandings() {

    const rows = await query("public_standings", {
        season: true,
        order: "position"
    });

    return standingsTable(rows);
}


/* PLAYER STATISTICS */

const statFields = {
    goals: "Top Scorers",
    assists: "Top Assists",
    yellow_cards: "Yellow Cards",
    red_cards: "Red Cards",
    clean_sheets: "Clean Sheets",
    man_of_match: "Man of the Match",
    matches_played: "Matches Played",
    minutes_played: "Minutes Played"
};

async function loadStatistics(field = "goals") {

    if (!Object.hasOwn(statFields, field)) {
        field = "goals";
    }

    const rows = await query("public_player_stats", {
        season: true
    });

    const sorted = rows
        .filter(r => r[field] != null)
        .sort((a, b) =>
            Number(b[field]) - Number(a[field])
        );

    return `
        <div class="module-grid">

            ${Object.entries(statFields).map(
                ([key, label]) => `
                    <a class="module-card"
                       href="#statistics/${key}">
                        ${icon("chart-no-axes-column")}
                        <span>${esc(label)}</span>
                    </a>
                `
            ).join("")}

        </div>

        ${section(statFields[field], table(
            ["#", "Player", "Team", "Total"],
            sorted.map((r, i) => [
                i + 1,
                playerLink(r.player_code, r.full_name),
                esc(r.team_name || "—"),
                number(r[field])
            ])
        ))}
    `;
}


/* AUCTION AND WALLET */

async function loadAuction() {

    const [wallets, auctions] =
        await Promise.all([

            query("team_wallets", {
                season: true,
                order: "team_name"
            }),

            query("public_auctions", {
                season: true,
                order: "full_name"
            })

        ]);

    return `
        ${section("Team Wallets", grid(
            wallets.map(w => `
                <div class="wallet-card">

                    <h3>${esc(w.team_name)}</h3>

                    <p>Budget: ${number(w.team_budget)}</p>

                    <p>Spent: ${number(w.amount_spent)}</p>

                    <p>Remaining Balance</p>

                    <div class="stat-value">
                        ${number(w.remaining_balance)}
                    </div>

                    <p>Players Purchased:
                        ${number(w.players_purchased)}
                    </p>

                </div>
            `),
            "wallet-grid"
        ))}

        ${section("Auction Results", table(
            ["Player", "Category", "Team",
             "Market Value", "Price", "Status"],

            auctions.map(a => [
                playerLink(a.player_code, a.full_name),
                esc(a.auction_category || "—"),
                esc(a.team_name || "—"),
                number(a.market_value),
                number(a.auction_price),
                badge(a.auction_status)
            ])
        ))}
    `;
}


/* REGISTRATION */

async function loadRegistration() {

    const s = currentSeason();

    if (!s) {
        return empty("No registration season available.");
    }

    const now = Date.now();

    const open = s.registration_open
        && (!s.registration_start
            || new Date(s.registration_start).getTime() <= now)
        && (!s.registration_end
            || new Date(s.registration_end).getTime() >= now);

    return `
        <div class="content-card">

            <h3>${esc(s.season_name)} Registration</h3>

            ${badge(open
                ? "Registration Open"
                : "Registration Closed")}

            <p>Minimum age: 15 years.</p>

            <p>Only eligible Cholakkulam residents
               may register.</p>

            <p>Registration commits the player
               to tournament participation.</p>

            <p>Deadline:
                ${esc(date(s.registration_end))}
            </p>

        </div>

        ${open
            ? pending(
                "The secure registration form is not yet connected."
              )
            : empty("Registration is currently closed.")}
    `;
}


/* PLAYER CARDS */

async function loadCards() {

    return pending(
        "Player ID cards, PDF downloads and QR verification will be available after the card system is configured."
    );
}


/* TRANSFERS */

async function loadTransfers() {

    return pending(
        "Season-to-season player transfer history will be available after historical data import."
    );
}


/* AWARDS */

async function loadAwards() {

    const rows = await query("public_awards", {
        season: true,
        order: "display_order"
    });

    return grid(rows.map(a => `
        <div class="award-card">

            ${image(
                a.photo_url ||
                a.player_photo_url ||
                a.team_logo_url,
                "profile-photo",
                "trophy"
            )}

            <h3>${esc(a.award_name)}</h3>

            <p>${esc(
                a.player_name ||
                a.team_name ||
                a.recipient_name ||
                "—"
            )}</p>

            <p>${esc(a.description || "")}</p>

        </div>
    `), "awards-grid");
}


/* NEWS */

function newsCard(n) {

    return `
        <article class="news-card">

            ${n.image_url
                ? image(n.image_url, "news-image", "newspaper")
                : ""}

            ${badge(n.category)}

            <h3>${esc(n.title)}</h3>

            <p style="white-space:pre-wrap">
                ${esc(n.content)}
            </p>

            <p>${esc(date(n.published_at))}</p>

        </article>
    `;
}

async function loadNews() {

    const rows = await query("public_news", {
        order: "published_at",
        ascending: false
    });

    const filtered = rows.filter(n =>
        !n.season_id ||
        !state.seasonId ||
        String(n.season_id) === String(state.seasonId)
    );

    return grid(filtered.map(newsCard), "news-grid");
}


/* GALLERY */

async function loadGallery() {

    const rows = await query(
        "public_gallery_albums",
        {
            order: "display_order"
        }
    );

    const filtered = rows.filter(a =>
        !a.season_id ||
        !state.seasonId ||
        String(a.season_id) === String(state.seasonId)
    );

    return grid(filtered.map(a => `
        <a class="gallery-card"
           href="#album/${esc(a.id)}">

            ${image(
                a.cover_photo_url,
                "gallery-image",
                "images"
            )}

            <h3>${esc(a.album_name)}</h3>

            <p>${esc(a.description || "")}</p>

        </a>
    `), "gallery-grid");
}

async function loadAlbum(id) {

    const rows = await query(
        "public_gallery_photos",
        {
            filters: { album_id: id },
            order: "display_order"
        }
    );

    return grid(rows.map(p => `
        <div class="gallery-card">

            ${image(
                p.photo_url,
                "gallery-image",
                "image"
            )}

            <p>${esc(p.caption || "")}</p>

        </div>
    `), "gallery-grid");
}


/* COMMITTEE */

async function loadCommittee() {

    const rows = await query("public_committee", {
        order: "display_order"
    });

    const filtered = rows.filter(m =>
        !m.season_id ||
        !state.seasonId ||
        String(m.season_id) === String(state.seasonId)
    );

    return grid(filtered.map(m => `
        <div class="committee-card">

            ${image(
                m.photo_url,
                "member-photo",
                "user-round"
            )}

            <h3>${esc(m.full_name)}</h3>

            ${badge(m.designation)}

            <p>${esc(m.description || "")}</p>

        </div>
    `), "committee-grid");
}


/* RULES */

async function loadRules() {

    const rows = await query("public_rules", {
        order: "display_order"
    });

    const filtered = rows.filter(r =>
        !r.season_id ||
        !state.seasonId ||
        String(r.season_id) === String(state.seasonId)
    );

    return filtered.length
        ? filtered.map(r => `
            <div class="content-card">

                ${badge(r.category)}

                <h3>${esc(r.title)}</h3>

                <p style="white-space:pre-wrap">
                    ${esc(r.content)}
                </p>

            </div>
        `).join("")
        : empty("Tournament rules have not been published.");
}


/* ABOUT CSL */

async function loadAbout() {

    const rows = await query("public_site_content", {
        filters: { content_key: "about" }
    });

    const a = rows[0];

    return `
        <div class="content-card">

            ${a?.image_url
                ? image(a.image_url, "cover-image", "shield")
                : ""}

            <h3>${esc(a?.title || "Cholakkulam Super League")}</h3>

            <p style="white-space:pre-wrap">
                ${esc(a?.content ||
                    "Cholakkulam Super League is an annual 7-a-side football tournament organized by the local community of Cholakkulam, promoting teamwork, sportsmanship and community spirit.")}
            </p>

        </div>
    `;
}


/* ROUTE HANDLERS */

const handlers = {
    dashboard: loadDashboard,
    seasons: loadSeasonPage,
    teams: loadTeams,
    team: loadTeam,
    players: loadPlayers,
    player: loadPlayer,
    fixtures: () => loadFixtures(false),
    live: () => loadFixtures(true),
    match: loadMatch,
    standings: loadStandings,
    statistics: loadStatistics,
    auction: loadAuction,
    registration: loadRegistration,
    cards: loadCards,
    transfers: loadTransfers,
    awards: loadAwards,
    gallery: loadGallery,
    album: loadAlbum,
    news: loadNews,
    committee: loadCommittee,
    rules: loadRules,
    about: loadAbout
};


/* NAVIGATION */

async function navigate(scroll = true) {

    const requestId = ++state.requestId;

    let [route, param] =
        (location.hash.slice(1) || "home").split("/");

    if (route !== "home" &&
        !Object.hasOwn(handlers, route)) {
        route = "home";
    }

    try {
        param = param ? decodeURIComponent(param) : undefined;
    } catch {
        param = undefined;
    }

    state.route = route;

    setMenu(false);

    $("homePage").hidden = route !== "home";
    $("innerPage").hidden = route === "home";
    $("loadingIndicator").hidden = false;

    if (scroll) {
        window.scrollTo(0, 0);
    }

    try {

        if (route === "home") {

            await loadHome(requestId);

        } else {

            $("pageTitle").textContent =
                titles[route] || "CSL";

            $("pageContent").innerHTML = "";

            renderFilters(route);

            const needsSeason = [
                "dashboard", "teams", "fixtures",
                "live", "standings", "statistics",
                "auction", "awards"
            ];

            const html =
                needsSeason.includes(route) &&
                !state.seasonId
                ? empty("Add a season to get started.")
                : await handlers[route](param);

            if (requestId !== state.requestId) return;

            $("pageContent").innerHTML = html;

            bindPageEvents();
        }

    } catch (error) {

        if (requestId !== state.requestId) return;

        console.error("CSL:", error);

        $("homePage").hidden = true;
        $("innerPage").hidden = false;

        $("pageTitle").textContent = "CSL";

        $("pageContent").innerHTML = `
            <div class="error-state">
                ${icon("alert-circle")}
                <h3>Unable to Load Data</h3>
                <p>Please check your connection
                   and try again.</p>
                <button id="retryButton"
                        class="secondary-button">
                    Retry
                </button>
            </div>
        `;

        $("retryButton").onclick = () => navigate();

    } finally {

        if (requestId === state.requestId) {
            $("loadingIndicator").hidden = true;
            refreshIcons();
        }
    }
}


/* PAGE EVENTS */

function bindPageEvents() {

    $("playerSearch")?.addEventListener(
        "input", event => {

            const search =
                event.target.value.toLowerCase().trim();

            document.querySelectorAll("[data-search]")
                .forEach(card => {
                    card.hidden =
                        !card.dataset.search.includes(search);
                });
        }
    );

    document.querySelectorAll("[data-season-id]")
        .forEach(card => {

            card.addEventListener("click", event => {

                event.preventDefault();

                state.seasonId = card.dataset.seasonId;

                updateSeasonSelector();
                updateHero();

                if (location.hash === "#dashboard") {
                    navigate();
                } else {
                    location.hash = "dashboard";
                }
            });
        });
}


/* APPLICATION START */

async function init() {

    refreshIcons();

    setupMenu();

    $("backButton").addEventListener("click", () => {

        const parentRoutes = {
            player: "players",
            team: "teams",
            match: "fixtures",
            album: "gallery"
        };

        location.hash =
            parentRoutes[state.route] || "home";
    });

    $("seasonSelect").addEventListener(
        "change",
        event => selectSeason(event.target.value)
    );

    $("loadingIndicator").hidden = false;

    try {

        await loadSeasons();

        window.addEventListener(
            "hashchange", () => navigate()
        );

        await navigate();

        // Refresh live scores every 30 seconds.
        setInterval(() => {

            if (document.hidden) return;

            if (state.route === "home") {

                loadHome(state.requestId)
                    .catch(console.error);

            } else if (
                ["live", "match"].includes(state.route)
            ) {

                navigate(false);
            }

        }, 30000);

    } catch (error) {

        console.error("CSL initialization:", error);

        $("homePage").hidden = true;
        $("innerPage").hidden = false;

        $("pageTitle").textContent =
            "Connection Error";

        $("pageContent").innerHTML = `
            <div class="error-state">

                ${icon("wifi-off")}

                <h3>Database Connection Failed</h3>

                <p>Please check the Supabase
                   configuration and try again.</p>

                <button id="reloadButton"
                        class="secondary-button">
                    Reload Website
                </button>

            </div>
        `;

        $("reloadButton").onclick =
            () => location.reload();

        $("loadingIndicator").hidden = true;

        refreshIcons();
    }
}

document.addEventListener(
    "DOMContentLoaded",
    init
);
