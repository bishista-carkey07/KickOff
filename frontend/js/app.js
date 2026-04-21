// API base URL — change this if you move the project folder
const API = '../backend';
const LIVE_API = '../backend/live.php';

const app = {
    user: null,
    MATCH_CONFIG: {
        FIRST_HALF: 5,
        HT_DURATION: 2,
        SECOND_HALF: 5
    },
    init() {
        this.checkAuth();
        this.setupNavigation();
        this.navigate('home');
        this._startLivePolling();
    },

    _livePoller: null,
    _startLivePolling() {
        this._updateLiveNav();
        this._livePoller = setInterval(() => this._updateLiveNav(), 8000);
    },

    async _updateLiveNav() {
        try {
            const res  = await fetch(`${LIVE_API}?action=get_live&_t=${Date.now()}`, { credentials:'same-origin', cache:'no-store' });
            const data = await res.json();
            const dot  = document.getElementById('navLiveDot');
            if (dot) dot.style.display = (data.status === 'success' && data.matches.length > 0) ? 'block' : 'none';
        } catch(e) {}
    },

    async checkAuth() {
        try {
            const res = await fetch(`${API}/auth.php?action=me`, { credentials: 'same-origin' });
            const data = await res.json();
            if (data.status === 'success') {
                this.user = { username: data.username, role: data.role };
            } else {
                this.user = null;
            }
        } catch(e) { 
            console.error('Auth Check Failed', e); 
            this.user = null;
        }
        this.updateAuthUI();
    },

    updateAuthUI() {
        const authSection = document.getElementById('authSection');
        if (this.user) {
            authSection.innerHTML = `
                <span style="color:var(--accent-neon); margin-right: 15px;">[${this.user.role.toUpperCase()}] ${this.user.username}</span>
                ${this.user.role === 'admin' ? '<button class="btn" style="margin-right:15px; border-color:var(--accent-neon)" onclick="app.createTournamentModal()">+ New Tournament</button>' : ''}
                <button class="btn" onclick="app.logout()">Logout</button>
            `;
        } else {
            authSection.innerHTML = `
                <button class="btn" id="btnLoginAdmin" onclick="app.navigate('login-admin')">Login as Admin</button>
                <button class="btn" id="btnLoginPlayer" onclick="app.navigate('login')">Login as Player</button>
                <button class="btn btn-primary" id="btnSignup" onclick="app.navigate('signup')">Sign Up</button>
            `;
        }
    },

    setupNavigation() {
        document.querySelectorAll('.nav-links a').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                this.navigate(e.currentTarget.getAttribute('data-route'));
            });
        });
    },

    navigate(route) {
        if (!this.user && (route === 'alpha' || route === 'beta')) {
            this.showAlert('You must be logged in to access the tournament modes.');
            this.navigate('login');
            return;
        }

        const main = document.getElementById('app');

        if (route === 'home') {
            main.innerHTML = `
                <section class="hero glass-panel">
                    <h2>Welcome to KICK<span class="accent">OFF</span></h2>
                    <p>The ultimate football tournament orchestration system. Register for matches, see your stats, and dominate the brackets.</p>
                </section>

                <section class="mode-cards">
                    <div class="mode-card" onclick="app.navigate('alpha')">
                        <h3>Mode Alpha</h3>
                        <p>Structured Team Tournaments. Register full teams and generate automatic tie-sheets based on bracket logic.</p>
                        <button class="btn">View Alpha</button>
                    </div>
                    <div class="mode-card" onclick="app.navigate('beta')">
                        <h3>Mode Beta</h3>
                        <p>Individual player registration. Players join open Alpha tournaments and are drafted later.</p>
                        <button class="btn">View Beta</button>
                    </div>
                    <div class="mode-card" onclick="app.navigate('chaos')">
                        <h3>Mode Chaos</h3>
                        <p>Street rules stakes. Calculate complex payout distributions based on individual player bets instantly.</p>
                        <button class="btn">View Chaos</button>
                    </div>
                </section>

                <div id="homeLeaderboard" style="margin-top: 3rem;"></div>

                ${this.user && this.user.role === 'admin' ? `
                    <div class="glass-panel" style="margin-top:3rem">
                        <h3 style="color:var(--accent-neon); margin-bottom:1rem;">Admin Controls</h3>
                        <div style="display:flex; flex-wrap:wrap; gap:10px;">
                            <button class="btn btn-primary" onclick="app.createTournamentModal()">+ New Tournament</button>
                            <button class="btn" style="border-color:#3b82f6; color:#3b82f6;" onclick="app.navigate('substitute-manager')">🔄 Substitute Manager</button>
                            <button class="btn" style="border-color:#f59e0b; color:#f59e0b;" onclick="app.navigate('stats-manager')">⚡ Stats Manager</button>
                        </div>
                    </div>
                ` : ''}
            `;
            this.renderLeaderboard('homeLeaderboard');
        } else if (route === 'alpha') {
            this.renderAlpha();
        } else if (route === 'beta') {
            this.renderBeta();
        } else if (route === 'chaos') {
            if (window.chaosData) chaosData.render();
            else document.getElementById('app').innerHTML = '<div class="glass-panel text-center">Chaos module not loaded.</div>';
        } else if (route === 'leaderboards') {
            this.renderLeaderboard('app');
        } else if (route === 'live-matches') {
            this.renderLiveMatches();
        } else if (route === 'stats-manager') {
            this.renderStatsManager();
        } else if (route === 'substitute-manager') {
            this.renderSubstituteManager();
        } else if (route === 'login') {
            this.showLogin('player');
        } else if (route === 'login-admin') {
            this.showLogin('admin');
        } else if (route === 'signup') {
            this.showSignup();
        }
    },

    // --- Mode Alpha Logic --- //
    async renderAlpha() {
        const main = document.getElementById('app');
        main.innerHTML = `<div class="glass-panel text-center">Loading Alpha Tournaments...</div>`;
        
        try {
            const res = await fetch(`${API}/tournament.php?action=list_tournaments&mode=alpha&_t=${Date.now()}`, { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json();
            
            let html = `
            <div class="glass-panel" style="max-width: 800px; margin: 0 auto; margin-top:2rem;">
                <h2 style="color:var(--accent-neon); margin-bottom:1rem;">Mode Alpha: Structured Brackets</h2>
                <p style="color:var(--text-secondary); margin-bottom: 2rem;">Register your entire team into an upcoming structured tournament.</p>
            `;

            const alphaTournaments = data.status === 'success' ? data.data : [];
            const signingUp = alphaTournaments.filter(t => t.status === 'signing_up');
            const activeAlpha = alphaTournaments.filter(t => t.status === 'active');

            if (alphaTournaments.length === 0) {
                html += `<p class="text-center text-secondary">No Alpha tournaments available right now.</p>`;
            }

            // --- Open for Registration ---
            if (signingUp.length > 0) {
                html += `<h4 style="color:var(--text-secondary);font-size:0.78rem;text-transform:uppercase;letter-spacing:2px;margin-bottom:1rem;border-bottom:1px solid var(--border-color);padding-bottom:0.5rem;">📋 Open for Registration</h4>`;
                signingUp.forEach(t => {
                    const canGen = (t.team_count ?? 0) >= 2;
                    const gateNote = !canGen
                        ? `<p style="color:#f59e0b;margin:0.2rem 0 0.8rem;font-size:0.88rem;">⚠ Need at least 2 teams. Current: ${t.team_count ?? 0}.</p>` : '';
                    const genBtn = canGen
                        ? `<button class="btn btn-danger" onclick="app.lockAlphaBracket(${t.id}, this)">🎲 Generate Tie Sheet</button>`
                        : `<button class="btn btn-danger" disabled style="opacity:0.45;">🎲 Generate Tie Sheet</button>`;
                    html += `
                    <div style="border:1px solid var(--border-color);padding:1rem;border-radius:10px;margin-bottom:1rem;background:rgba(0,0,0,0.15);">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem">
                            <h3 style="color:var(--text-primary);margin:0">${t.name}</h3>
                            ${this.user && this.user.role === 'admin' ? `
                                <button class="btn" style="padding:2px 8px; font-size:0.7rem; border-color:var(--text-secondary); color:var(--text-secondary);" 
                                    onclick="app.editTournamentModal(${t.id}, '${t.name.replace(/'/g,"\\'")}', ${t.team_size})">📝 Edit</button>
                            ` : ''}
                        </div>
                        <p style="color:var(--text-secondary);margin-bottom:1rem;font-size:0.88rem;">
                            Status: <span style="color:var(--accent-neon)">Open Registrations</span> &nbsp;|&nbsp; 
                            <span style="color:#f59e0b; font-weight:700;">${t.team_size}v${t.team_size}</span> &nbsp;|&nbsp; 
                            ${t.registered_count}
                        </p>
                        ${this.user && this.user.role === 'admin' ? `
                            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:0.6rem;">
                                ${genBtn}
                                <button class="btn" style="border-color:var(--accent-neon);color:var(--accent-neon);" onclick="app.loadAlphaTeams(${t.id},'alpha_teams_${t.id}', this)">👁 View Teams</button>
                                <button class="btn" style="border-color:var(--danger);color:var(--danger);" onclick="app.deleteTournament(${t.id}, '${t.name.replace(/'/g,"\\'")}')">🗑 Delete Tournament</button>
                            </div>
                            ${gateNote}
                            <div id="alpha_teams_${t.id}" style="margin-top:0.5rem;"></div>
                        ` : `<button class="btn btn-primary" onclick="app.registerAlphaTeamModal(${t.id}, ${t.team_size})">Build &amp; Register Team Roster (${t.team_size} Players)</button>`}
                    </div>`;
                });
            }

            // --- Active Tournaments ---
            if (activeAlpha.length > 0) {
                html += `<h4 style="color:var(--text-secondary);font-size:0.78rem;text-transform:uppercase;letter-spacing:2px;margin:1.5rem 0 1rem;border-bottom:1px solid var(--border-color);padding-bottom:0.5rem;">🏆 Active Tournaments</h4>`;
                activeAlpha.forEach(t => {
                    const hasBkt = t.has_bracket;
                    const sColor = hasBkt ? 'var(--accent-neon)' : '#f59e0b';
                    const sLabel = hasBkt ? 'Tie Sheet Generated' : 'Active — No Bracket Yet';
                    const stuckNote = !hasBkt ? `<p style="color:#f59e0b;font-size:0.85rem;margin:0.4rem 0;">⚠ Tournament is active but bracket is missing. Click Reset to fix.</p>` : '';
                    const bracketEl = hasBkt ? `<div id="alpha_bracket_${t.id}" style="margin-top:0.8rem;"></div>` : '';
                    html += `
                    <div style="border:1px solid ${hasBkt ? 'rgba(0,245,160,0.2)' : 'rgba(245,158,11,0.25)'};padding:1rem;border-radius:10px;margin-bottom:1rem;background:rgba(0,0,0,0.15);">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem">
                            <h3 style="color:var(--text-primary);margin:0">${t.name}</h3>
                            ${this.user && this.user.role === 'admin' ? `
                                <button class="btn" style="padding:2px 8px; font-size:0.7rem; border-color:var(--text-secondary); color:var(--text-secondary);" 
                                    onclick="app.editTournamentModal(${t.id}, '${t.name.replace(/'/g,"\\'")}', ${t.team_size})">📝 Edit</button>
                            ` : ''}
                        </div>
                        <p style="color:var(--text-secondary);margin-bottom:1rem;font-size:0.88rem;">Status: <span style="color:${sColor}">${sLabel}</span> &nbsp;|&nbsp; <span style="color:#f59e0b; font-weight:700;">${t.team_size}v${t.team_size}</span> &nbsp;|&nbsp; ${t.registered_count}</p>
                        ${this.user && this.user.role === 'admin' ? `
                            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:0.5rem;">
                                <button class="btn btn-danger" onclick="app.undoAlphaBracket(${t.id})">↩ ${hasBkt ? 'Undo Tie Sheet' : 'Reset to Sign-Up'}</button>
                                <button class="btn" style="border-color:var(--accent-neon);color:var(--accent-neon);" onclick="app.loadAlphaTeams(${t.id},'alpha_teams_${t.id}', this)">👁 View Teams</button>
                                ${hasBkt ? `<button class="btn" style="border-color:var(--accent-neon);color:var(--accent-neon);" onclick="window.scrollTo({top: document.getElementById('alpha_bracket_${t.id}').offsetTop - 100, behavior:'smooth'})">🏷 View Bracket</button>` : ''}
                                <button class="btn" style="border-color:#94a3b8;color:#94a3b8;" onclick="app.loadBetaWaitlist(${t.id},'alpha_leftout_${t.id}')">👁 Left Out Players</button>
                                <button class="btn" style="border-color:var(--danger);color:var(--danger);" onclick="app.deleteTournament(${t.id}, '${t.name.replace(/'/g,"\\'")}')">🗑 Delete</button>
                            </div>
                            ${stuckNote}
                            <div id="alpha_teams_${t.id}" style="margin-top:0.5rem;"></div>
                            <div id="alpha_leftout_${t.id}" style="margin-top:0.5rem;"></div>
                        ` : `<p style="color:var(--text-secondary);font-size:0.9rem;">Registration is closed. Tournament is in progress.</p>`}
                        ${bracketEl}
                    </div>`;
                });
            }

            html += `</div><div id="alphaResultContainer" style="max-width:800px;margin:0 auto;"></div>`;
            main.innerHTML = html;

            if (window.bracket) {
                activeAlpha.filter(t => t.has_bracket).forEach(t => {
                    window.bracket.fetchAndRenderBracket(t.id, `alpha_bracket_${t.id}`, t.name);
                });
            }
        } catch(e) { console.error(e); main.innerHTML = `<div class="glass-panel text-center" style="color:var(--danger);">Error loading Alpha: ${e.message}</div>`; }
    },

    registerAlphaTeamModal(tid, requiredSize = 7) {
        if(!this.user) return alert("You must be logged in as Player!");
        this.appState = { tid, requiredSize, members: [] };
        const html = `
            <div style="text-align:left">
                <h3 style="color:var(--accent-neon); margin-bottom:1rem">Roster Registration</h3>
                <input type="text" id="reg_team_name" class="form-control" placeholder="Team Name" style="margin-bottom:1rem">
                
                <h4>Add Player</h4>
                <div style="display:flex; gap:10px; margin-bottom:1rem">
                    <input type="text" id="reg_p_name" class="form-control" placeholder="Player Name">
                    <select id="reg_p_pos" class="form-control" style="width:100px">
                        <option>FW</option><option>MF</option><option>DF</option><option>GK</option>
                    </select>
                    <button class="btn btn-primary" onclick="app.addAlphaMember()">Add</button>
                </div>
                
                <ul id="roster_list" style="margin-bottom:1rem; min-height:100px; border:1px solid var(--border-color); padding:10px; list-style:none">
                    <li style="color:var(--text-secondary)">No players added yet. Exactly ${this.appState.requiredSize} required (at least 1 GK).</li>
                </ul>
                
                <button class="btn btn-primary" style="width:100%" onclick="app.submitAlphaRoster()">Submit Full Roster</button>
            </div>
        `;
        this.openModal(html);
    },

    addAlphaMember() {
        const name = document.getElementById('reg_p_name').value.trim();
        const pos = document.getElementById('reg_p_pos').value;
        if(!name) return;
        this.appState.members.push({name, pos});
        document.getElementById('reg_p_name').value = '';
        
        const list = document.getElementById('roster_list');
        list.innerHTML = this.appState.members.map((m, i) => `<li>${i+1}. ${m.name} - <span style="color:var(--accent-neon)">${m.pos}</span></li>`).join('');
    },

    async submitAlphaRoster() {
        const tname = document.getElementById('reg_team_name').value.trim();
        const reqSize = this.appState.requiredSize;
        if(!tname) return app.showAlert("Enter team name.");
        if(this.appState.members.length !== reqSize) return app.showAlert(`Exactly ${reqSize} players required on roster.`);
        const hasGK = this.appState.members.some(m => m.pos === 'GK');
        if(!hasGK) return app.showAlert("At least 1 Goalkeeper (GK) is required in the roster.");

        const res = await fetch(`${API}/tournament.php?action=register_team`, {
            method:'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tournament_id: this.appState.tid, 
                team_name: tname,
                players: this.appState.members
            }) 
        });
        const data = await res.json();
        if(data.status === 'success') {
            app.showAlert('Your team and full roster is securely registered!');
            this.renderAlpha();
        } else app.showAlert(data.message);
    },

    async lockAlphaBracket(tid, btn = null) {
        if(btn) { btn.disabled = true; btn.innerText = 'Generating...'; }
        try {
            const res  = await fetch(`${API}/tournament.php?action=generate_bracket`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({tournament_id: tid})
            });
            // Read raw text first — catches PHP fatal errors that aren't JSON
            const raw = await res.text();
            let data;
            try { data = JSON.parse(raw); }
            catch(e) { throw new Error(`Server returned non-JSON. Check PHP error logs.\n\n${raw.slice(0,200)}`); }

            if(data.status === 'success') {
                await this.renderAlpha();
                setTimeout(() => {
                    const el = document.getElementById('alpha_bracket_' + tid);
                    if(el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 300);
            } else {
                app.showAlert(data.message || 'Failed to generate tiesheet.');
                if(btn) { btn.disabled = false; btn.innerText = '🎲 Generate Tie Sheet'; }
            }
        } catch(e) {
            app.showAlert('Error generating tiesheet:\n' + e.message);
            if(btn) { btn.disabled = false; btn.innerText = '🎲 Generate Tie Sheet'; }
        }
    },

    async undoAlphaBracket(tid) {
        try {
            const res  = await fetch(`${API}/tournament.php?action=undo_bracket`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({tournament_id: tid})
            });
            const data = await res.json();
            if (data.status === 'success') {
                const el = document.getElementById('alphaResultContainer');
                if (el) el.innerHTML = "<div class='glass-panel'><p style='color:var(--accent-neon); font-weight:bold;'>Tie sheet removed. Registrations are open again.</p></div>";
                this.renderAlpha();
            } else {
                app.showAlert(data.message || 'Failed to undo bracket.');
            }
        } catch(e) {
            app.showAlert('Network error undoing bracket.');
        }
    },

    async deleteTournament(tid, name) {
        if (!confirm(`CAUTION: Delete tournament "${name}"? This will remove all teams, matches, and anonymous player data. This cannot be undone.`)) return;
        try {
            const res = await fetch(`${API}/tournament.php?action=delete_tournament`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournament_id: tid })
            });
            const data = await res.json();
            if (data.status === 'success') {
                this.showAlert('✅ Tournament deleted successfully.');
                if (this.currentRoute === 'alpha') this.renderAlpha();
                else if (this.currentRoute === 'beta') this.renderBeta();
            } else {
                this.showAlert('Error: ' + data.message);
            }
        } catch(e) {
            this.showAlert('Network error deleting tournament.');
        }
    },

    // --- Mode Beta Logic --- //
    async renderBeta() {
        const main = document.getElementById('app');
        main.innerHTML = `<div class="glass-panel text-center">Loading Beta Drafting Pools...</div>`;
        
        try {
            const alphaRes = await fetch(`${API}/tournament.php?action=list_tournaments&mode=alpha`, { credentials: 'same-origin' });
            const alphaData = await alphaRes.json();
            
            let html = `
            <div class="glass-panel" style="max-width: 800px; margin: 0 auto; margin-top:2rem;">
                <h2 style="color:var(--accent-neon); margin-bottom:1rem;">Mode Beta: Draft Generator</h2>
                <p style="color:var(--text-secondary); margin-bottom: 2rem;">Sign up individually to join the automatic draft pool.</p>
            `;

            let alphaSignups = [];
            if (alphaData.status === 'success') {
                alphaSignups = alphaData.data.filter(t => t.status === 'signing_up');
            }
            this.betaOpenTournaments = alphaSignups.map(t => ({ id: t.id, name: t.name }));

            if (this.user && this.user.role !== 'admin') {
                html += `
                <div style="border: 1px solid var(--border-color); padding: 1rem; border-radius:8px; margin-bottom:1rem;">
                    <h3 style="color:var(--text-primary); margin-bottom: 0.5rem">Join an Alpha Tournament as Individual Player</h3>
                    <p style="color:var(--text-secondary); margin-bottom: 1rem;">
                        Choose any open Alpha tournament and register individual players without a team.
                    </p>
                    ${alphaSignups.length > 0
                        ? `<button class="btn btn-primary" onclick="app.registerBetaGroupModal()">+ Register Players (Select Alpha Tournament)</button>`
                        : `<p style="color:var(--text-secondary);">No Alpha tournaments are currently open for individual registration.</p>`}
                </div>`;
            }

            if (alphaSignups.length > 0) {
                alphaSignups.forEach(t => {
                    html += `
                     <div style="border: 1px solid var(--border-color); padding: 1rem; border-radius:8px; margin-bottom:1rem;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:0.5rem">
                            <h3 style="color:var(--text-primary);margin:0">${t.name} (Alpha Pool)</h3>
                            ${this.user && this.user.role === 'admin' ? `
                                <button class="btn" style="padding:2px 8px; font-size:0.7rem; border-color:var(--text-secondary); color:var(--text-secondary);" 
                                    onclick="app.editTournamentModal(${t.id}, '${t.name.replace(/'/g,"\\'")}', ${t.team_size})">📝 Edit</button>
                            ` : ''}
                        </div>
                        <p style="color:var(--text-secondary); margin-bottom: 1rem;">Status: <span style="color:var(--accent-neon)">Waitlist Open</span> | <span style="color:#f59e0b; font-weight:700;">${t.team_size}v${t.team_size}</span> | ${t.registered_count}</p>
                        
                        ${this.user && this.user.role === 'admin' ? `
                            <!-- Admin View -->
                            <div style="margin-bottom:0.8rem;">
                                <p style="color:var(--text-secondary); font-size:0.85rem; margin-bottom:0.5rem;">⚽ Draft requirements: Each team gets 1 GK + ${t.team_size - 1} field players.</p>
                                <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
                                    <span style="background:rgba(0,245,160,0.1); border:1px solid rgba(0,245,160,0.3); border-radius:6px; padding:3px 10px; font-size:0.82rem; color:var(--accent-neon); font-weight:700;">⚽ ${t.team_size} players/team</span>
                                    <button class="btn" style="background:var(--danger); border-color:var(--danger);" onclick="app.lockBetaDraft(${t.id}, ${t.team_size})">🎲 Execute Draft & Lock</button>
                                    <button class="btn" style="border-color:var(--accent-neon); color:var(--accent-neon);" onclick="app.loadBetaWaitlist(${t.id}, 'beta_waitlist_${t.id}')">👁 View Waitlist</button>
                                    <button class="btn" style="border-color:var(--danger); color:var(--danger);" onclick="app.deleteTournament(${t.id}, '${t.name.replace(/'/g,"\\'")}')">🗑 Delete</button>
                                </div>
                                <p style="font-size:0.8rem; color:var(--text-secondary); margin-top:0.5rem;">Drafted teams are generated directly into the tournament. Admin can then go to Mode Alpha to generate the final Tie Sheet.</p>
                            </div>
                            <div id="beta_waitlist_${t.id}" style="margin-top:0.5rem;"></div>
                        ` : `
                            <!-- Player View -->
                            <p style="color:var(--text-secondary);">Individual registrations are mapped to open Alpha tournaments from the section above.</p>
                        `}
                    </div>`;
                });
            } else {
                html += `<p class="text-center text-secondary">No Alpha drafts currently open for registration.</p>`;
            }

            html += `</div>
            <div id="betaResultContainer" style="max-width: 800px; margin: 0 auto;"></div>`;
            main.innerHTML = html;

        } catch(e) { console.error(e); }
    },

    async loadAlphaTeams(tid, containerId, btnElement = null) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (container.innerHTML.trim() !== '') {
            container.innerHTML = '';
            if (btnElement) btnElement.innerHTML = '👁 View Teams';
            return;
        }

        if (btnElement) btnElement.innerHTML = '👁 Hide Teams';

        container.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Loading teams...</p>`;
        try {
            const res  = await fetch(`${API}/tournament.php?action=get_teams&tournament_id=${tid}&_t=${Date.now()}`, { credentials: 'same-origin', cache: 'no-store' });
            const data = await res.json();
            if (data.status !== 'success') throw new Error(data.message);
            if (data.teams.length === 0) {
                container.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">No teams registered yet.</p>`;
                return;
            }
            container.innerHTML = data.teams.map(team => `
                <div style="background:rgba(0,0,0,0.25); border:1px solid var(--border-color); border-radius:8px; padding:0.8rem; margin-bottom:0.6rem;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
                        <strong style="color:var(--text-primary);">🏆 ${team.name}</strong>
                        <button class="btn" style="padding:3px 10px; font-size:0.78rem; background:var(--danger); border-color:var(--danger);"
                            onclick="app.removeTeam(${team.id}, ${tid}, '${(team.name||'').replace(/'/g,'')}')">✕ Remove</button>
                    </div>
                    <div style="display:flex; flex-wrap:wrap; gap:6px;">
                        ${team.players.map(p => `
                            <span style="background:rgba(var(--accent-rgb,0,245,160),0.1); border:1px solid var(--border-color); border-radius:4px; padding:2px 8px; font-size:0.8rem;">
                                ${p.display_name} <span style="color:var(--accent-neon); font-size:0.75rem;">[${p.position}]</span>
                            </span>
                        `).join('')}
                    </div>
                    <p style="color:var(--text-secondary); font-size:0.75rem; margin-top:0.4rem;">${team.players.length} player(s)</p>
                </div>
            `).join('');
        } catch(e) {
            container.innerHTML = `<p style="color:var(--danger); font-size:0.85rem;">Error: ${e.message}</p>`;
        }
    },



    async loadBetaWaitlist(tid, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">Loading waitlist...</p>`;
        try {
            const res  = await fetch(`${API}/tournament.php?action=get_waitlist&tournament_id=${tid}`, { credentials: 'same-origin' });
            const data = await res.json();
            if (data.status !== 'success') throw new Error(data.message);
            if (data.players.length === 0) {
                container.innerHTML = `<p style="color:var(--text-secondary); font-size:0.85rem;">No players registered yet.</p>`;
                return;
            }
            const posColors = { GK: '#f59e0b', DF: '#3b82f6', MF: '#10b981', FW: '#ef4444' };
            container.innerHTML = `
                <div style="background:rgba(0,0,0,0.2); border:1px solid var(--border-color); border-radius:8px; padding:0.8rem;">
                    <p style="font-size:0.82rem; margin-bottom:0.6rem;">
                        <span style="color:var(--text-secondary);">Total: <strong style="color:var(--text-primary);">${data.players.length}</strong></span>
                        &nbsp;|&nbsp;
                        <span style="color:#f59e0b;">GKs: <strong>${data.gk_count}</strong></span>
                        ${data.gk_count < 2 ? '<span style="color:var(--danger); font-size:0.8rem;"> ⚠ Need at least 2 GKs to run draft!</span>' : '<span style="color:#10b981;"> ✓ GK requirement met</span>'}
                    </p>
                    <div style="display:flex; flex-wrap:wrap; gap:6px;">
                        ${data.players.map(p => `
                            <span style="background:rgba(0,0,0,0.3); border:1px solid ${posColors[p.position]||'var(--border-color)'}; border-radius:4px; padding:2px 8px; font-size:0.8rem;">
                                ${p.display_name} <span style="color:${posColors[p.position]||'#aaa'}; font-size:0.75rem;">[${p.position}]</span>
                            </span>
                        `).join('')}
                    </div>
                </div>
            `;
        } catch(e) {
            container.innerHTML = `<p style="color:var(--danger); font-size:0.85rem;">Error: ${e.message}</p>`;
        }
    },

    registerBetaGroupModal(preselectedTid = null) {
        if(!this.user) return this.showAlert('You must be logged in to register players!');
        const openTournaments = this.betaOpenTournaments || [];
        if (openTournaments.length < 1) {
            return this.showAlert('No Alpha tournaments are currently open.');
        }

        const defaultTid = preselectedTid && openTournaments.some(t => Number(t.id) === Number(preselectedTid))
            ? Number(preselectedTid)
            : Number(openTournaments[0].id);

        this.betaState = { members: [] };
        const html = `
            <div style="text-align:left">
                <h3 style="color:var(--accent-neon); margin-bottom:0.3rem">Register Player for Alpha Tournament</h3>
                <p style="color:var(--text-secondary); font-size:0.85rem; margin-bottom:1rem;">
                    Choose an Alpha tournament, then register one player at a time.<br>
                    When enough players exist, Alpha can draft them into teams.<br>
                    <strong style="color:#f59e0b;">Each registration is a single player.</strong>
                </p>

                <div style="margin-bottom:1rem;">
                    <label for="beta_tournament_select" style="display:block; color:var(--text-secondary); margin-bottom:0.4rem;">Tournament</label>
                    <select id="beta_tournament_select" class="form-control">
                        ${openTournaments.map(t => `<option value="${t.id}" ${Number(t.id) === defaultTid ? 'selected' : ''}>${t.name}</option>`).join('')}
                    </select>
                </div>

                <h4 style="margin-bottom:0.5rem;">Player Details</h4>
                <div style="display:flex; gap:8px; margin-bottom:1rem; flex-wrap:wrap;">
                    <input type="text" id="beta_p_name" class="form-control" placeholder="Player Name" style="flex:1; min-width:140px;">
                    <select id="beta_p_pos" class="form-control" style="width:90px;">
                        <option value="FW">FW</option>
                        <option value="MF">MF</option>
                        <option value="DF">DF</option>
                        <option value="GK">GK</option>
                    </select>
                </div>

                <p id="beta_gk_warning" style="color:#f59e0b; font-size:0.82rem; display:none;">⚠ If this player is a GK, you help the draft balance the team.</p>

                <button class="btn btn-primary" id="betaSubmitBtn" style="width:100%;" onclick="app.submitBetaGroup()">Register Player</button>
            </div>
        `;
        this.openModal(html);
    },

    async submitBetaGroup() {
        const tidSelect = document.getElementById('beta_tournament_select');
        const selectedTid = tidSelect ? parseInt(tidSelect.value, 10) : null;
        if (!selectedTid) return this.showAlert('Please select a tournament first.');
        const playerNameInput = document.getElementById('beta_p_name');
        const playerPosInput = document.getElementById('beta_p_pos');
        const playerName = playerNameInput ? playerNameInput.value.trim() : '';
        const playerPos = playerPosInput ? playerPosInput.value : 'MF';
        if (!playerName) return this.showAlert('Please enter a player name.');

        const btn = document.getElementById('betaSubmitBtn');
        if (btn) { btn.disabled = true; btn.innerText = 'Registering...'; }

        try {
            const res  = await fetch(`${API}/tournament.php?action=register_group`, {
                method:  'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ tournament_id: selectedTid, players: [{ name: playerName, pos: playerPos }] })
            });
            const data = await res.json();
            if (data.status === 'success') {
                this.closeModal();
                this.showAlert(`✅ Player added to the Alpha tournament waitlist!`);
                this.renderBeta();
            } else {
                this.showAlert(data.message || 'Registration failed.');
                if (btn) { btn.disabled = false; btn.innerText = 'Register Player'; }
            }
        } catch(e) {
            this.showAlert('Network error. Unable to connect to the server.');
            if (btn) { btn.disabled = false; btn.innerText = 'Register Player'; }
        }
    },

    async lockBetaDraft(tid, teamSize) {
        const res = await fetch(`${API}/tournament.php?action=execute_draft`, {
            method:'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({tournament_id: tid, team_size: teamSize || 7}) 
        });
        const data = await res.json();
        if(data.status === 'success') {
            const container = document.getElementById('betaResultContainer');
            const syncedText = (typeof data.alpha_synced_teams === 'number' && data.alpha_synced_teams > 0)
                ? `<p style="color:var(--accent-neon); font-size:0.9rem; margin-top:0.5rem;">Synced to Alpha teams: <strong>${data.alpha_synced_teams}</strong></p>`
                : '';
            container.innerHTML = `
            <div class="glass-panel" style="border: 2px solid var(--accent-neon); margin-top:2rem;">
                <h3 style="color:var(--accent-neon); margin-bottom: 0.5rem">Draft Complete!</h3>
                <p style="margin:0">Teams matched. Remaining waitlist is size: <span style="color:var(--danger)">${data.substitutes_count}</span></p>
                ${syncedText}
                <p style="color:var(--text-secondary); font-size:0.9rem; margin-top:0.5rem;">Use Toggle Substitute Pool on dashboard to access substitutes.</p>
            </div>`;
            this.renderBeta();
        } else app.showAlert(data.message);
    },

    async undoBetaDraft(tid) {
        const res = await fetch(`${API}/tournament.php?action=undo_beta_draft`, {
            method:'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tournament_id: tid })
        });
        const data = await res.json();
        if (data.status === 'success') {
            const container = document.getElementById('betaResultContainer');
            if (container) {
                container.innerHTML = "<div class='glass-panel' style='border:2px solid var(--accent-neon); margin-top:2rem;'><p style='margin:0; color:var(--accent-neon); font-weight:700;'>Beta draft undone. Waitlist is open again.</p></div>";
            }
            this.renderBeta();
        } else {
            this.showAlert(data.message || 'Unable to undo beta draft.');
        }
    },

    async renderStatsManager() {
        const main = document.getElementById('app');
        main.innerHTML = `<div class="glass-panel text-center">Loading player data...</div>`;

        try {
            const res = await fetch(`${API}/stats.php?action=get_all_players`, { credentials: 'same-origin' });
            const data = await res.json();

            if (data.status !== 'success') throw new Error(data.message);

            let rows = data.data.map(p => `
                <tr id="row_${p.id}">
                    <td>
                        <strong>${p.display_name}</strong><br>
                        <span style="color:var(--text-secondary);font-size:0.78rem;">${p.username}</span>
                        ${p.player_code ? `<span style="background:rgba(0,245,160,0.1);border:1px solid rgba(0,245,160,0.3);border-radius:3px;padding:1px 5px;font-size:0.7rem;color:var(--accent-neon);margin-left:4px;">${p.player_code}</span>` : ''}
                    </td>
                    <td style="color:var(--text-secondary);font-size:0.82rem;">${p.team_name ? `<span style="background:rgba(255,255,255,0.06);padding:2px 6px;border-radius:4px;">Team: ${p.team_name}</span>` : '—'}</td>
                    <td><span style="color:var(--accent-neon)">${p.position}</span></td>
                    <td>
                        <input type="number" id="goals_${p.id}" value="${p.total_goals}" min="0"
                            style="width:70px; background:var(--surface); border:1px solid var(--border-color); color:var(--text-primary); padding:4px 8px; border-radius:6px; text-align:center;">
                    </td>
                    <td>
                        <input type="number" id="assists_${p.id}" value="${p.total_assists}" min="0"
                            style="width:70px; background:var(--surface); border:1px solid var(--border-color); color:var(--text-primary); padding:4px 8px; border-radius:6px; text-align:center;">
                    </td>
                    <td>${p.matches_played ?? 0}</td>
                    <td>
                        <div style="display:flex; gap:6px;">
                            <button class="btn btn-primary" style="padding:4px 14px; font-size:0.82rem;"
                                onclick="app.updatePlayerStats(${p.id})" id="savebtn_${p.id}">Save</button>
                            <button class="btn btn-danger" style="padding:4px 10px; font-size:0.82rem;"
                                onclick="app.removePlayerFromTeam(${p.id})">Remove</button>
                        </div>
                    </td>
                </tr>
            `).join('');

            main.innerHTML = `
                <div class="glass-panel" style="max-width:900px; margin: 2rem auto;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem; flex-wrap:wrap; gap:10px;">
                        <h2 style="color:var(--accent-neon); margin:0;">⚡ Stats Manager</h2>
                        <div style="display:flex; gap:10px; align-items:center;">
                            <input type="text" id="statsSearch" class="form-control" placeholder="Search player..." style="width:200px;"
                                oninput="app.filterStatsTable(this.value)">
                            <button class="btn" onclick="app.navigate('home')" style="border-color:var(--border-color);">← Back</button>
                        </div>
                    </div>
                    <p style="color:var(--text-secondary); margin-bottom:1.5rem; font-size:0.9rem;">Set absolute goals and assists for any player. Remove unlinks a player from their team (auto-fills from waitlist if team drops below 7).</p>
                    <div style="overflow-x:auto;">
                        <table class="leaderboard" id="statsTable">
                            <thead>
                                <tr>
                                    <th>Player</th>
                                    <th>Team</th>
                                    <th>Pos</th>
                                    <th>Goals</th>
                                    <th>Assists</th>
                                    <th>Matches</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody id="statsTableBody">
                                ${rows || '<tr><td colspan="7" class="text-center">No players found.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        } catch(e) {
            main.innerHTML = `<div class="glass-panel text-center" style="color:var(--danger);">Failed to load players: ${e.message}</div>`;
        }
    },

    async removePlayerFromTeam(playerId) {
        if (!confirm('Remove this player from their team? A waitlist player will be auto-assigned if the team drops below 7.')) return;
        try {
            const res = await fetch(`${API}/admin.php?action=remove_player_from_team`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ player_id: playerId })
            });
            const data = await res.json();
            if (data.status === 'success') {
                this.showAlert(data.message || 'Player successfully removed.');
                await this.renderStatsManager(); // Re-render to show updated rosters/waitlist
            } else {
                this.showAlert(data.message || 'Failed to remove player.');
            }
        } catch(e) {
            console.error('Remove player error:', e);
            this.showAlert('Network error removing player.');
        }
    },

    filterStatsTable(query) {
        const q = query.toLowerCase();
        document.querySelectorAll('#statsTableBody tr').forEach(row => {
            const text = row.innerText.toLowerCase();
            row.style.display = text.includes(q) ? '' : 'none';
        });
    },

    async updatePlayerStats(playerId) {
        const goalsInput   = document.getElementById(`goals_${playerId}`);
        const assistsInput = document.getElementById(`assists_${playerId}`);
        const saveBtn      = document.getElementById(`savebtn_${playerId}`);

        const goals   = parseInt(goalsInput.value);
        const assists = parseInt(assistsInput.value);

        if (isNaN(goals) || isNaN(assists) || goals < 0 || assists < 0) {
            return this.showAlert('Goals and assists must be non-negative numbers.');
        }

        saveBtn.disabled = true;
        saveBtn.innerText = 'Saving...';

        try {
            const res = await fetch(`${API}/admin.php?action=update_stats`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ player_id: playerId, goals, assists })
            });
            const data = await res.json();
            if (data.status === 'success') {
                saveBtn.innerText = '✓ Saved';
                saveBtn.style.background = 'var(--success, #10b981)';
                saveBtn.style.borderColor = 'var(--success, #10b981)';
                setTimeout(() => {
                    saveBtn.innerText = 'Save';
                    saveBtn.style.background = '';
                    saveBtn.style.borderColor = '';
                    saveBtn.disabled = false;
                }, 2000);
            } else {
                this.showAlert(data.message || 'Update failed.');
                saveBtn.disabled = false;
                saveBtn.innerText = 'Save';
            }
        } catch(e) {
            this.showAlert('Network error. Unable to connect to the server.');
            saveBtn.disabled = false;
            saveBtn.innerText = 'Save';
        }
    },

    /* ════════════════════════════════════════════
       LIVE MATCHES
       ════════════════════════════════════════════ */
    _liveRefreshTimer: null,
    _liveMatchTimers: {},

    async renderLiveMatches() {
        const main = document.getElementById('app');
        main.innerHTML = `<div class="glass-panel text-center">Loading live matches...</div>`;

        // Clear existing timers
        clearInterval(this._liveRefreshTimer);
        Object.values(this._liveMatchTimers).forEach(clearInterval);
        this._liveMatchTimers = {};

        await this._drawLiveMatches();

        // Auto-refresh every 5s for other users to see score updates
        this._liveRefreshTimer = setInterval(async () => {
            if (document.getElementById('liveMatchesRoot')) {
                await this._drawLiveMatches(true); // soft refresh
            } else {
                clearInterval(this._liveRefreshTimer);
            }
        }, 5000);
    },

    async _drawLiveMatches(softRefresh = false) {
        try {
            const res  = await fetch(`${LIVE_API}?action=get_live&_t=${Date.now()}`, { credentials:'same-origin', cache:'no-store' });
            const data = await res.json();

            const isAdmin = this.user && this.user.role === 'admin';
            const main    = document.getElementById('app');
            if (!main) return;

            // Update nav dot
            const dot = document.getElementById('navLiveDot');
            if (dot) dot.style.display = (data.status === 'success' && data.matches.length > 0) ? 'block' : 'none';

            if (!data.matches || data.matches.length === 0) {
                main.innerHTML = `
                    <div class="glass-panel" id="liveMatchesRoot" style="max-width:700px;margin:2rem auto;text-align:center;">
                        <h2 style="color:var(--accent-neon);margin-bottom:1rem;">🔴 Live Matches</h2>
                        <p style="color:var(--text-secondary);">No matches are currently live.</p>
                        <p style="color:var(--text-secondary);font-size:0.9rem;margin-top:0.5rem;">When an admin starts a match from the tie sheet, it will appear here.</p>
                        <button class="btn" style="margin-top:1.5rem;" onclick="app.navigate('home')">← Back to Home</button>
                    </div>`;
                return;
            }

            let html = `<div id="liveMatchesRoot" style="max-width:760px;margin:0 auto;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5rem;flex-wrap:wrap;gap:10px;">
                    <h2 style="color:#ff5050;">🔴 Live Matches</h2>
                    <button class="btn" onclick="app.navigate('home')">← Back</button>
                </div>`;

            data.matches.forEach(m => {
                html += this._renderLiveCard(m, isAdmin);
            });

            html += `</div>`;

            if (!softRefresh) {
                main.innerHTML = html;
            } else {
                // Soft update: scores, goal logs, and draw section when match hits full time
                data.matches.forEach(m => {
                    const scoreEl = document.getElementById(`live_score_${m.id}`);
                    if (scoreEl) {
                        const oldScore = scoreEl.textContent;
                        const newScore = `${m.team1_score}  —  ${m.team2_score}`;
                        if (oldScore !== newScore) {
                            scoreEl.textContent = newScore;
                            const card = scoreEl.closest('.live-match-card');
                            if (card) {
                                card.classList.add('goal-flash');
                                setTimeout(() => card.classList.remove('goal-flash'), 1000);
                            }
                        }
                    }
                    const logEl = document.getElementById(`goal_log_${m.id}`);
                    if (logEl) logEl.innerHTML = this._renderGoalLog(m.goals, m.team1_id, m.team1_name, m.team2_id, m.team2_name);

                    // Dynamically update finish button + draw section when full time is reached
                    const totalMatchTime = this.MATCH_CONFIG.FIRST_HALF + this.MATCH_CONFIG.HT_DURATION + this.MATCH_CONFIG.SECOND_HALF;
                    const nowFinished = (Date.now() - parseInt(m.started_at)) / 60000 >= totalMatchTime;
                    const finishBtn = document.getElementById(`finishbtn_${m.id}`);
                    if (finishBtn && nowFinished) {
                        finishBtn.style.background   = 'rgba(0,245,160,0.1)';
                        finishBtn.style.borderColor  = 'var(--accent-neon)';
                        finishBtn.style.color        = 'var(--accent-neon)';
                        finishBtn.textContent        = '🏁 Finish Match';
                    }
                    // Show draw picker if full time and scores are tied
                    const drawSection = document.getElementById(`draw_section_${m.id}`);
                    if (drawSection && nowFinished) {
                        const scoreText = document.getElementById(`live_score_${m.id}`)?.textContent || '';
                        const parts = scoreText.split('—').map(p => parseInt(p.trim()));
                        const isDraw = parts.length === 2 && parts[0] === parts[1];
                        drawSection.style.display = isDraw ? 'block' : 'none';
                    }
                });
            }

            // Start clock timers for each live match
            Object.values(this._liveMatchTimers).forEach(clearInterval);
            this._liveMatchTimers = {};
            data.matches.forEach(m => {
                this._startMatchClock(m.id, parseInt(m.started_at), parseInt(m.second_half_at) || null, m.halftime_done);
            });

        } catch(e) {
            console.error('Live matches error:', e);
        }
    },

    _renderLiveCard(m, isAdmin) {
        const goalLog = this._renderGoalLog(m.goals, m.team1_id, m.team1_name, m.team2_id, m.team2_name);
        const t1Initials = (m.team1_name || 'T1').slice(0, 2).toUpperCase();
        const t2Initials = (m.team2_name || 'T2').slice(0, 2).toUpperCase();

        const elapsedMin = (Date.now() - parseInt(m.started_at)) / 60000;
        const totalMatchTime = this.MATCH_CONFIG.FIRST_HALF + this.MATCH_CONFIG.HT_DURATION + this.MATCH_CONFIG.SECOND_HALF;
        const isFinished = elapsedMin >= totalMatchTime;

        const adminControls = isAdmin ? `
            <div class="admin-match-controls">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
                    <span class="control-label">Match Control Center</span>
                    <div style="display:flex; gap:8px;">
                        <button class="btn" style="padding:4px 10px;font-size:0.7rem;background:rgba(255,255,255,0.05);border-color:rgba(255,255,255,0.2);"
                            onclick="app._unliveMatch(${m.id})">↩ Revert</button>
                        <button class="btn" id="finishbtn_${m.id}" style="padding:4px 12px;font-size:0.75rem;background:${isFinished ? 'rgba(0,245,160,0.1)' : 'rgba(239,68,68,0.1)'};border-color:${isFinished ? 'var(--accent-neon)' : '#ef4444'};color:${isFinished ? 'var(--accent-neon)' : '#ef4444'};"
                            onclick="app._handleFinishMatch(${m.id}, ${m.team1_score}, ${m.team2_score}, ${m.team1_id}, '${(m.team1_name || 'Team 1').replace(/'/g,"\\'").replace(/"/g,"&quot;")}', ${m.team2_id}, '${(m.team2_name || 'Team 2').replace(/'/g,"\\'").replace(/"/g,"&quot;")}')">
                            ${isFinished ? '🏁 Finish Match' : '⏹ Stop Live'}
                        </button>
                    </div>
                </div>
                
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:1rem;">
                    <div class="form-group" style="margin-bottom:0;">
                        <label style="font-size:0.65rem;">SCORING TEAM</label>
                        <select id="goal_team_${m.id}" class="form-control" style="font-size:0.85rem;" onchange="app._loadGoalScorers(${m.id},${m.team1_id},'${(m.team1_name || 'Team 1').replace(/'/g,"\\'").replace(/"/g,"&quot;")}',${m.team2_id},'${(m.team2_name || 'Team 2').replace(/'/g,"\\'").replace(/"/g,"&quot;")}')">
                            <option value="">-- Team --</option>
                            <option value="${m.team1_id}">${m.team1_name || 'Team 1'}</option>
                            <option value="${m.team2_id}">${m.team2_name || 'Team 2'}</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin-bottom:0;">
                        <label style="font-size:0.65rem;">SCORER</label>
                        <select id="goal_scorer_${m.id}" class="form-control" style="font-size:0.85rem;">
                            <option value="">-- Scorer --</option>
                        </select>
                    </div>
                </div>
                
                <button class="btn btn-primary" style="width:100%;margin-bottom:1.5rem;font-size:0.85rem;" onclick="app._submitGoal(${m.id})">⚽ Record Goal</button>
                <div id="goal_form_msg_${m.id}" style="margin-bottom:1rem;font-size:0.8rem;text-align:center;"></div>

                <div id="draw_section_${m.id}" style="display:${(isFinished && m.team1_score === m.team2_score) ? 'block' : 'none'}; border-top:1px solid rgba(255,255,255,0.05);padding-top:1rem;">
                    <span class="control-label" style="display:block;margin-bottom:0.8rem;">🤝 Match is Draw — Pick Winner (Penalties)</span>
                    <div style="display:flex;gap:10px;">
                        <button class="btn" style="flex:1;font-size:0.85rem;padding:10px;border-color:var(--accent-neon);color:var(--accent-neon);" onclick="app._endLiveMatch(${m.id},${m.team1_id},'${(m.team1_name || 'Team 1').replace(/'/g,"\\'").replace(/"/g,"&quot;")}')">🏆 ${m.team1_name || 'Team 1'}</button>
                        <button class="btn" style="flex:1;font-size:0.85rem;padding:10px;border-color:var(--accent-neon);color:var(--accent-neon);" onclick="app._endLiveMatch(${m.id},${m.team2_id},'${(m.team2_name || 'Team 2').replace(/'/g,"\\'").replace(/"/g,"&quot;")}')">🏆 ${m.team2_name || 'Team 2'}</button>
                    </div>
                </div>
            </div>` : '';

        const statusHtml = isFinished 
            ? `<div class="live-indicator" id="status_ind_${m.id}" style="color:var(--text-secondary);">FINISHED</div>`
            : `<div class="live-indicator" id="status_ind_${m.id}"><span class="pulse"></span> LIVE</div>`;

        return `
            <div class="live-match-card">
                <div class="match-status-bar">
                    ${statusHtml}
                    <div style="color:var(--text-secondary);font-weight:600;">${m.tourn_name || 'Tournament'}</div>
                </div>

                <div class="premium-scoreboard">
                    <div class="team-display">
                        <span class="team-initials">${t1Initials}</span>
                        <div class="team-name-large">${m.team1_name}</div>
                    </div>

                    <div class="score-center">
                        <div class="digital-score" id="live_score_${m.id}">${m.team1_score}  —  ${m.team2_score}</div>
                        <div class="match-clock-large" id="clock_${m.id}">0'</div>
                    </div>

                    <div class="team-display">
                        <span class="team-initials">${t2Initials}</span>
                        <div class="team-name-large">${m.team2_name}</div>
                    </div>
                </div>

                <div id="goal_log_${m.id}">${goalLog}</div>
                ${adminControls}
            </div>`;
    },

    _renderGoalLog(goals, t1id, t1name, t2id, t2name) {
        if (!goals || goals.length === 0)
            return `<div class="timeline-container" style="text-align:center;color:var(--text-secondary);font-size:0.85rem;">No major events recorded yet.</div>`;

        const events = goals.map(g => {
            const isLeft = String(g.team_id) === String(t1id);
            return `
                <div class="timeline-event ${isLeft ? 'left' : 'right'}">
                    <div class="event-dot"></div>
                    <div class="event-details">
                        <span class="event-time">${g.minute}'</span>
                        <span class="event-label">⚽ GOAL!</span>
                        <span class="event-player">${g.scorer}</span>
                    </div>
                </div>`;
        }).join('');

        return `
            <div class="timeline-container">
                <div class="timeline-line"></div>
                ${events}
            </div>`;
    },

    // Match clock — calculates from started_at (Unix ms)
    _startMatchClock(matchId, startedAtMs, secondHalfMs, halftimeDone) {
        const clockEl = document.getElementById(`clock_${matchId}`);
        if (!clockEl) return;

        const FIRST_HALF  = 5;    // minutes
        const HT_DURATION = 2;    // minutes halftime break
        const SECOND_HALF = 5;    // minutes

        const tick = () => {
            if (!document.getElementById(`clock_${matchId}`)) {
                clearInterval(this._liveMatchTimers[matchId]);
                return;
            }
            const nowMs    = Date.now();
            const elapsedMs= nowMs - startedAtMs;
            const elapsedMin = elapsedMs / 60000;

            const { FIRST_HALF, HT_DURATION, SECOND_HALF } = this.MATCH_CONFIG;
            let display = '';

            if (elapsedMin < FIRST_HALF) {
                // First half
                const min = Math.max(1, Math.ceil(elapsedMin));
                display = `<span class="minute">${min}'</span><span style="color:var(--text-secondary);font-size:0.75rem;margin-left:6px;">1st Half</span>`;

            } else if (elapsedMin < FIRST_HALF + HT_DURATION) {
                // Halftime break
                const htRemaining = Math.ceil((FIRST_HALF + HT_DURATION - elapsedMin));
                display = `<span class="ht-badge">⏸ HALF TIME &nbsp;|&nbsp; ${htRemaining}' remaining</span>`;

            } else {
                // Second half: offset by halftime
                const secondElapsed = elapsedMin - FIRST_HALF - HT_DURATION;
                const min2 = FIRST_HALF + Math.max(1, Math.ceil(secondElapsed));

                if (min2 >= FIRST_HALF + SECOND_HALF) {
                    display = `<span class="ft-badge">✅ FULL TIME</span>`;
                    const ind = document.getElementById(`status_ind_${matchId}`);
                    if (ind && ind.innerHTML.includes('LIVE')) {
                        ind.style.color = 'var(--text-secondary)';
                        ind.innerHTML = 'FINISHED';
                    }
                } else {
                    display = `<span class="minute">${min2}'</span><span style="color:var(--text-secondary);font-size:0.75rem;margin-left:6px;">2nd Half</span>`;
                }
            }

            clockEl.innerHTML = display;
        };

        tick();
        this._liveMatchTimers[matchId] = setInterval(tick, 1000);
    },

    // Load scorers for the selected team into the dropdown
    async _loadGoalScorers(matchId, t1id, t1name, t2id, t2name) {
        const teamSel   = document.getElementById(`goal_team_${matchId}`);
        const scorerSel = document.getElementById(`goal_scorer_${matchId}`);
        if (!teamSel || !scorerSel) return;

        const selectedTeamId = parseInt(teamSel.value);
        if (!selectedTeamId) {
            scorerSel.innerHTML = '<option value="">-- Select Scorer --</option>';
            return;
        }

        scorerSel.innerHTML = '<option>Loading...</option>';
        try {
            const res  = await fetch(`${LIVE_API}?action=get_match&match_id=${matchId}`, { credentials:'same-origin' });
            const data = await res.json();
            if (data.status !== 'success') throw new Error(data.message);

            const players = selectedTeamId === t1id ? data.match.team1_players : data.match.team2_players;
            const posLabel = { FW:'FW', MF:'MF', DF:'DF', GK:'GK' };
            scorerSel.innerHTML = '<option value="">-- Select Scorer --</option>' +
                (players || []).map(p => `<option value="${p.id}">${p.display_name} [${posLabel[p.position]||p.position}]</option>`).join('');
        } catch(e) {
            scorerSel.innerHTML = '<option value="">Error loading players</option>';
        }
    },

    async _submitGoal(matchId) {
        const teamSel   = document.getElementById(`goal_team_${matchId}`);
        const scorerSel = document.getElementById(`goal_scorer_${matchId}`);
        const msgEl     = document.getElementById(`goal_form_msg_${matchId}`);
        const clockEl   = document.getElementById(`clock_${matchId}`);

        const teamId   = parseInt(teamSel?.value);
        const playerId = parseInt(scorerSel?.value);

        // Both are required
        if (!teamId || !playerId) {
            if (msgEl) { msgEl.style.color = 'var(--danger)'; msgEl.textContent = '⚠ Both team and scorer are required.'; }
            return;
        }

        // Get current match minute from clock
        const minuteText = clockEl?.querySelector('.minute')?.textContent || '1\'';
        const minute = parseInt(minuteText) || 1;

        try {
            const res = await fetch(`${LIVE_API}?action=add_goal`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ match_id: matchId, team_id: teamId, player_id: playerId, minute })
            });
            const data = await res.json();
            if (data.status === 'success') {
                if (msgEl) { msgEl.style.color = 'var(--accent-neon)'; msgEl.textContent = `✅ Goal recorded at ${minute}'!`; }
                // Reset form
                if (teamSel)   teamSel.value = '';
                if (scorerSel) scorerSel.innerHTML = '<option value="">-- Select Scorer --</option>';
                // Refresh display
                await this._drawLiveMatches(true);
            } else {
                if (msgEl) { msgEl.style.color = 'var(--danger)'; msgEl.textContent = data.message || 'Error recording goal.'; }
            }
        } catch(e) {
            if (msgEl) { msgEl.style.color = 'var(--danger)'; msgEl.textContent = 'Network error.'; }
        }
    },

    async _unliveMatch(matchId) {
        if (!confirm('REVERT MATCH? This will move the match back to "Pending" in the bracket.\n\nNote: If you want to finish the match and save scores, use "Finish Match" instead.')) return;
        try {
            const res = await fetch(`${LIVE_API}?action=unlive_match`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ match_id: matchId })
            });
            const data = await res.json();
            if (data.status === 'success') {
                this.showAlert('✅ Match reverted to pending status.');
                await this._updateLiveNav();
                await this._drawLiveMatches();
            } else {
                this.showAlert('Error: ' + data.message);
            }
        } catch(e) {
            this.showAlert('Network error un-living match.');
        }
    },

    async _handleFinishMatch(matchId, s1, s2, t1id, t1name, t2id, t2name) {
        // pull the most up-to-date score from the UI to prevent stale onclick bindings from softRefresh
        const scoreEl = document.getElementById(`live_score_${matchId}`);
        if (scoreEl) {
            const parts = scoreEl.textContent.split('—').map(p => parseInt(p.trim()));
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                s1 = parts[0];
                s2 = parts[1];
            }
        }

        if (s1 > s2) {
            await this._endLiveMatch(matchId, t1id, t1name, `Final Result: ${s1}-${s2}. Declare ${t1name} winner?`);
        } else if (s2 > s1) {
            await this._endLiveMatch(matchId, t2id, t2name, `Final Result: ${s1}-${s2}. Declare ${t2name} winner?`);
        } else {
            // Draw
            this.showAlert(`Draw Detected (${s1}-${s2}). You must manually pick the winner using the buttons below (e.g. after penalties).`);
            // The manual buttons will be visible in the UI now because of the draw logic in _renderLiveCard
        }
    },

    async _endLiveMatch(matchId, winnerId, winnerName, customConfirm = null) {
        const msg = customConfirm || `Declare ${winnerName} as the winner and end this match?`;
        if (!confirm(msg)) return;
        try {
            const res = await fetch(`${LIVE_API}?action=end_match`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ match_id: matchId, winner_id: winnerId })
            });
            const data = await res.json();
            if (data.status === 'success') {
                clearInterval(this._liveRefreshTimer);
                this.showAlert(`🏆 Match ended! ${winnerName} advances to the next round!`);
                this._updateLiveNav();
            } else {
                this.showAlert('Error: ' + data.message);
            }
        } catch(e) {
            this.showAlert('Network error ending match.');
        }
    },

    async renderLeaderboard(containerId) {
        const container = document.getElementById(containerId);
        if(!container) return;
        container.innerHTML = `<div class="glass-panel text-center">Loading Leaderboards...</div>`;
        
        try {
            const res = await fetch(`${API}/stats.php?action=leaderboard`, { credentials: 'same-origin' });
            const data = await res.json();
            
            let html = `
                <div class="glass-panel">
                    <h2 style="margin-bottom: 1rem; color:var(--accent-neon);">🏆 Global Leaderboard <span style="font-size:0.75rem; color:var(--text-secondary); font-weight:normal;">Top 10</span></h2>
                    <table class="leaderboard">
                        <tr>
                            <th>Rank</th>
                            <th>Player</th>
                            <th>Team</th>
                            <th>Pos</th>
                            <th>Goals</th>
                            <th>Assists</th>
                        </tr>
            `;

            if (data.status === 'success' && data.data.length > 0) {
                data.data.forEach((p, idx) => {
                    const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx+1}`;
                    html += `<tr>
                        <td style="font-weight:bold;">${medal}</td>
                        <td><strong>${p.display_name}</strong></td>
                        <td style="color:var(--text-secondary); font-size:0.85rem;">${p.team_name || '—'}</td>
                        <td><span style="background:rgba(0,245,160,0.1); padding:2px 6px; border-radius:4px; font-size:0.8rem;">${p.position}</span></td>
                        <td style="color:var(--accent-neon); font-weight:bold;">${p.total_goals}</td>
                        <td style="color:var(--accent-neon);">${p.total_assists}</td>
                    </tr>`;
                });
            } else {
                html += `<tr><td colspan="6" class="text-center">No data found or database needs setup.</td></tr>`;
            }

            html += `</table></div>`;
            container.innerHTML = html;
        } catch(e) {
            container.innerHTML = `<div class="glass-panel text-center">Error loading leaderboards. Did you run the setup script?</div>`;
        }
    },

    // --- Substitute Manager (Admin Only) --- //
    async renderSubstituteManager() {
        const main = document.getElementById('app');
        main.innerHTML = `<div class="glass-panel text-center">Loading active tournaments...</div>`;
        try {
            const res  = await fetch(`${API}/tournament.php?action=list_tournaments&status=active`, { credentials: 'same-origin' });
            const data = await res.json();
            if (data.status !== 'success') throw new Error(data.message);

            const tourneys = data.data;
            const backBtn  = `<button class="btn" onclick="app.navigate('home')" style="border-color:var(--border-color);">← Back</button>`;

            if (tourneys.length === 0) {
                main.innerHTML = `
                    <div class="glass-panel" style="max-width:800px; margin:2rem auto;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
                            <h2 style="color:var(--accent-neon); margin:0;">🔄 Substitute Manager</h2>
                            ${backBtn}
                        </div>
                        <p style="color:var(--text-secondary);">No active tournaments found. Brackets/drafts must be locked first.</p>
                    </div>`;
                return;
            }

            main.innerHTML = `
                <div class="glass-panel" style="max-width:820px; margin:2rem auto;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem; flex-wrap:wrap; gap:10px;">
                        <h2 style="color:var(--accent-neon); margin:0;">🔄 Substitute Manager</h2>
                        ${backBtn}
                    </div>
                    <p style="color:var(--text-secondary); font-size:0.9rem; margin-bottom:1.5rem;">
                        Select a tournament to view its substitute bench and assign players to active teams.
                    </p>
                    <div style="margin-bottom:1.5rem;">
                        <label style="color:var(--text-secondary); font-size:0.85rem; display:block; margin-bottom:0.4rem;">Tournament</label>
                        <select id="sub_tourn_select" class="form-control" style="max-width:420px;" onchange="app.loadSubstituteRoster(this.value)">
                            <option value="">-- Select a Tournament --</option>
                            ${tourneys.map(t => `<option value="${t.id}">[${t.mode.toUpperCase()}] ${t.name}</option>`).join('')}
                        </select>
                    </div>
                    <div id="subRosterPanel"></div>
                </div>`;
        } catch(e) {
            main.innerHTML = `<div class="glass-panel text-center" style="color:var(--danger);">Error: ${e.message}</div>`;
        }
    },

    async loadSubstituteRoster(tid) {
        const panel = document.getElementById('subRosterPanel');
        if (!panel) return;
        if (!tid) { panel.innerHTML = ''; return; }
        panel.innerHTML = `<p style="color:var(--text-secondary);">Loading roster...</p>`;
        try {
            const res  = await fetch(`${API}/tournament.php?action=get_roster&tournament_id=${tid}`, { credentials: 'same-origin' });
            const data = await res.json();
            if (data.status !== 'success') throw new Error(data.message);

            const { teams, substitutes } = data;

            if (substitutes.length === 0) {
                panel.innerHTML = `
                    <div style="border-top:1px solid var(--border-color); padding-top:1rem;">
                        <p style="color:#10b981;">✓ No substitutes — all players are assigned to a team.</p>
                        ${this._renderCurrentTeams(teams, tid)}
                    </div>`;
                return;
            }

            const teamOptions = teams.map(t =>
                `<option value="${t.id}">${t.name} (${t.players.length} players)</option>`
            ).join('');

            const posColors = { GK:'#f59e0b', DF:'#3b82f6', MF:'#10b981', FW:'#ef4444' };

            panel.innerHTML = `
                <div style="border-top:1px solid var(--border-color); padding-top:1.5rem;">
                    <h3 style="margin-bottom:1rem;">Substitute Bench
                        <span style="font-size:0.8rem; color:var(--text-secondary); font-weight:normal;"> — ${substitutes.length} player(s)</span>
                    </h3>
                    <div style="display:grid; gap:0.6rem; margin-bottom:2rem;">
                        ${substitutes.map(s => `
                            <div style="display:flex; gap:10px; align-items:center; background:rgba(0,0,0,0.2); padding:0.7rem 1rem; border-radius:8px; border:1px solid var(--border-color); flex-wrap:wrap;">
                                <span style="flex:1; min-width:130px;">
                                    <strong>${s.display_name}</strong>
                                    <span style="color:${posColors[s.position]||'#aaa'}; font-size:0.8rem; margin-left:4px;">[${s.position}]</span>
                                </span>
                                <select id="team_sel_${s.id}" class="form-control" style="flex:1; min-width:180px; max-width:240px;">
                                    <option value="">-- Assign to Team --</option>
                                    ${teamOptions}
                                </select>
                                <button class="btn btn-primary" style="padding:5px 16px; white-space:nowrap;"
                                    onclick="app.assignSubstitute(${s.id}, ${tid}, 'team_sel_${s.id}')">
                                    Assign →
                                </button>
                            </div>
                        `).join('')}
                    </div>
                    ${this._renderCurrentTeams(teams, tid)}
                </div>`;
        } catch(e) {
            panel.innerHTML = `<p style="color:var(--danger);">Error: ${e.message}</p>`;
        }
    },

    _renderCurrentTeams(teams, tid) {
        if (!teams || teams.length === 0) return '';
        const posColors = { GK:'#f59e0b', DF:'#3b82f6', MF:'#10b981', FW:'#ef4444' };
        return `
            <div style="border-top:1px solid var(--border-color); padding-top:1rem;">
                <h4 style="color:var(--text-secondary); margin-bottom:0.8rem;">Current Squad Rosters</h4>
                ${teams.map(t => `
                    <div style="margin-bottom:1rem; background:rgba(0,0,0,0.15); border-radius:8px; padding:0.8rem; border:1px solid var(--border-color); position:relative;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <strong style="color:var(--accent-neon); display:block; margin-bottom:0.5rem;">🏆 ${t.name}</strong>
                            <button class="btn btn-danger" style="padding:2px 8px; font-size:0.75rem; border-color:var(--danger); color:var(--danger); background:transparent;"
                                onclick="app.removeTeam(${t.id}, ${tid}, '${t.name.replace(/['"]/g, "")}')">
                                🗑 Remove
                            </button>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:5px;">
                            ${t.players.map(p => `
                                <span style="border:1px solid ${posColors[p.position]||'var(--border-color)'}; border-radius:4px; padding:2px 8px; font-size:0.8rem;">
                                    ${p.display_name} <span style="color:${posColors[p.position]||'#aaa'}; font-size:0.75rem;">[${p.position}]</span>
                                </span>
                            `).join('')}
                        </div>
                        <p style="color:var(--text-secondary); font-size:0.75rem; margin-top:0.4rem;">${t.players.length} player(s)</p>
                    </div>
                `).join('')}
            </div>`;
    },

    async removeTeam(teamId, tid, teamName = '') {
        const displayName = teamName || `Team #${teamId}`;
        if (!confirm(`Remove team "${displayName}"?\nThis will also remove any anonymous players created specifically for this team.`)) return;
        try {
            const res = await fetch(`${API}/tournament.php?action=remove_team`, {
                method:  'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ team_id: teamId, tournament_id: tid })
            });
            const data = await res.json();
            if (data.status === 'success') {
                this.showAlert(`✅ "${displayName}" removed.`);
                // Refresh whichever view is currently active
                if (document.getElementById('subRosterPanel')) {
                    this.loadSubstituteRoster(tid);
                } else {
                    this.renderAlpha();
                }
            } else {
                this.showAlert(data.message || 'Removal failed.');
            }
        } catch(e) {
            this.showAlert('Network error removing team.');
        }
    },

    async assignSubstitute(playerId, tid, selId) {
        const teamId = document.getElementById(selId)?.value;
        if (!teamId) return this.showAlert('Please select a team to assign this player to.');
        try {
            const res  = await fetch(`${API}/admin.php?action=assign_substitute`, {
                method:  'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ player_id: playerId, team_id: parseInt(teamId), tournament_id: tid })
            });
            const data = await res.json();
            if (data.status === 'success') {
                // Refresh the roster panel without reloading the whole page
                this.loadSubstituteRoster(tid);
            } else {
                this.showAlert(data.message || 'Assignment failed.');
            }
        } catch(e) {
            this.showAlert('Network error assigning substitute.');
        }
    },

    // Modals & Auth Actions
    showLogin(type = 'player') {
        const isAdmin = type === 'admin';
        const title = isAdmin ? 'Admin Login' : 'Player Login';
        const accentColor = isAdmin ? '#f59e0b' : 'var(--accent-neon)';
        const borderStyle = isAdmin ? 'border: 2px solid #f59e0b;' : '';
        const main = document.getElementById('app');
        main.innerHTML = `
            <div class="glass-panel" style="max-width: 420px; margin: 0 auto; margin-top:2rem; ${borderStyle}">
                <div style="text-align:center; margin-bottom:1.5rem;">
                    ${isAdmin ? '<div style="font-size:2.5rem; margin-bottom:0.5rem;">🛡️</div>' : '<div style="font-size:2.5rem; margin-bottom:0.5rem;">⚽</div>'}
                    <h2 style="color:${accentColor}">${title}</h2>
                    <p style="color:var(--text-secondary); font-size:0.9rem; margin-top:0.3rem;">${isAdmin ? 'Administrative access only' : 'Enter your player credentials'}</p>
                </div>
                <div id="login_error" style="color:var(--danger); margin-bottom:1rem; text-align:center; padding:0.5rem; border-radius:4px;"></div>
                <div class="form-group"><label>Username</label><input type="text" id="l_user" class="form-control" placeholder="${isAdmin ? 'Admin username' : 'Your username'}"></div>
                <div class="form-group"><label>Password</label><input type="password" id="l_pass" class="form-control" placeholder="Password"></div>
                <button class="btn btn-primary" id="btnDoLogin" style="width:100%; background:${accentColor}; border-color:${accentColor}; color: #0f172a;" onclick="app.doLogin('${type}')">Login</button>
                ${!isAdmin ? `<p style="margin-top:1.5rem; text-align:center;">Don't have an account? <a href="#" onclick="app.navigate('signup'); return false;" style="color:var(--accent-neon); text-decoration:none;">Sign Up</a></p>` : ''}
                <p style="margin-top:1rem; text-align:center; font-size:0.85rem;"><a href="#" onclick="app.navigate('${isAdmin ? 'login' : 'login-admin'}'); return false;" style="color:var(--text-secondary); text-decoration:none;">Switch to ${isAdmin ? 'Player' : 'Admin'} Login →</a></p>
            </div>
        `;
        // Allow Enter key to submit
        setTimeout(() => {
            const passInput = document.getElementById('l_pass');
            if(passInput) passInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') app.doLogin(type); });
            const userInput = document.getElementById('l_user');
            if(userInput) userInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') app.doLogin(type); });
        }, 0);
    },

    showSignup() {
        const main = document.getElementById('app');
        main.innerHTML = `
            <div class="glass-panel" style="max-width: 400px; margin: 0 auto; margin-top:2rem;">
                <h2 style="margin-bottom:1rem;color:var(--accent-neon)">Register Player</h2>
                <div id="signup_error" style="color:var(--danger); margin-bottom:1rem; text-align:center;"></div>
                <div id="signup_success" style="color:var(--accent-neon); margin-bottom:1rem; text-align:center;"></div>
                <div class="form-group"><label>Username</label><input type="text" id="r_user" class="form-control"></div>
                <div class="form-group"><label>Password</label><input type="password" id="r_pass" class="form-control"></div>
                <div class="form-group"><label>Display Name (On Field)</label><input type="text" id="r_name" class="form-control"></div>
                <div class="form-group">
                    <label>Position</label>
                    <select id="r_pos" class="form-control">
                        <option value="FW">Forward</option><option value="MF">Midfielder</option>
                        <option value="DF">Defender</option><option value="GK">Goalkeeper</option>
                    </select>
                </div>
                <button class="btn btn-primary" style="width:100%" onclick="app.doSignup()">Sign Up</button>
                <p style="margin-top:1.5rem; text-align:center;">Already have an account? <a href="#" onclick="app.navigate('login'); return false;" style="color:var(--accent-neon); text-decoration:none;">Login</a></p>
            </div>
        `;
    },

    async doLogin(type = 'player') {
        const errDiv = document.getElementById('login_error');
        if(errDiv) errDiv.innerText = '';
        
        const f = { username: document.getElementById('l_user').value, password: document.getElementById('l_pass').value };
        if(!f.username || !f.password) {
            if(errDiv) errDiv.innerText = 'Please fill out all fields.';
            return;
        }

        const btn = document.getElementById('btnDoLogin');
        if(btn) { btn.disabled = true; btn.innerText = 'Logging in...'; }

        try {
            const res = await fetch(`${API}/auth.php?action=login`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(f)
            });
            const data = await res.json();
            if (data.status === 'success') {
                // Role-check: ensure admin tries to login via admin page and player via player page
                if (type === 'admin' && data.role !== 'admin') {
                    if(errDiv) errDiv.innerText = 'Access denied. This account does not have admin privileges.';
                    if(btn) { btn.disabled = false; btn.innerText = 'Login'; }
                    return;
                }
                if (type === 'player' && data.role === 'admin') {
                    if(errDiv) errDiv.innerText = 'Please use the Admin Login page for admin accounts.';
                    if(btn) { btn.disabled = false; btn.innerText = 'Login'; }
                    return;
                }
                this.checkAuth().then(() => this.navigate('home'));
            } else {
                if(errDiv) errDiv.innerText = data.message || 'Invalid credentials';
                if(btn) { btn.disabled = false; btn.innerText = 'Login'; }
            }
        } catch(e) {
            if(errDiv) errDiv.innerText = 'Network connection failed. Please check your internet or correct your database credentials.';
            if(btn) { btn.disabled = false; btn.innerText = 'Login'; }
        }
    },

    async doSignup() {
        const errDiv = document.getElementById('signup_error');
        const sucDiv = document.getElementById('signup_success');
        if(errDiv) errDiv.innerText = '';
        if(sucDiv) sucDiv.innerText = '';

        const f = { 
            username: document.getElementById('r_user').value, 
            password: document.getElementById('r_pass').value,
            display_name: document.getElementById('r_name').value,
            position: document.getElementById('r_pos').value
        };
        
        if(!f.username || !f.password || !f.display_name) {
            if(errDiv) errDiv.innerText = 'Please fill out all required fields.';
            return;
        }

        try {
            const res = await fetch(`${API}/auth.php?action=signup`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(f)
            });
            const data = await res.json();
            if (data.status === 'success') {
                if(sucDiv) sucDiv.innerText = 'Registered successfully! Redirecting to login...';
                setTimeout(() => { this.navigate('login'); }, 1500);
            } else {
                if(errDiv) errDiv.innerText = data.message || 'Registration failed.';
            }
        } catch(e) {
            if(errDiv) errDiv.innerText = 'Network error occurred.';
        }
    },

    async logout() {
        await fetch(`${API}/auth.php?action=logout`, { credentials: 'same-origin' });
        this.user = null;
        this.updateAuthUI();
        this.navigate('home');
    },

    createTournamentModal() {
        const html = `
            <h2 style="margin-bottom:1rem;color:var(--text-primary)">Create New Tournament</h2>
            <p style="color:var(--text-secondary); margin-bottom:1rem; font-size:0.9rem">Publish a tournament to start accepting player/team registrations.</p>
            <div class="form-group">
                <label>Tournament Name</label>
                <input type="text" id="new_tourn_name" class="form-control" placeholder="e.g. Summer Cup 2026">
            </div>
            <div class="form-group">
                <label>Tournament Mode</label>
                <select id="new_tourn_mode" class="form-control">
                    <option value="alpha">Mode Alpha (Structured Teams)</option>
                    <option value="beta">Mode Beta (Individual Player Draft)</option>
                    <option value="chaos">Mode Chaos (Stake Betting)</option>
                </select>
            </div>
            <div class="form-group">
                <label>Players per Team</label>
                <input type="number" id="new_tourn_size" class="form-control" value="7" min="2">
            </div>
            <button class="btn btn-primary" style="width:100%; margin-top:10px;" onclick="app.doCreateTournament()">Publish & Open Registrations</button>
        `;
        this.openModal(html);
    },

    async doCreateTournament() {
        const name = document.getElementById('new_tourn_name').value.trim();
        const mode = document.getElementById('new_tourn_mode').value;
        const size = parseInt(document.getElementById('new_tourn_size').value) || 7;
        if(!name) return app.showAlert("Please specify a name.");

        const res = await fetch(`${API}/tournament.php?action=create_tournament`, {
            method:'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({name, mode, team_size: size}) 
        });
        const data = await res.json();
        if(data.status === 'success') {
            app.showAlert('Tournament published! Registrations are now open.');
            // Refresh view if applicable
            if(mode === 'alpha') this.renderAlpha();
            if(mode === 'beta') this.renderBeta();
        } else {
            app.showAlert(data.message);
        }
    },

    editTournamentModal(tid, name, teamSize) {
        const html = `
            <h2 style="margin-bottom:1rem;color:var(--text-primary)">Edit Tournament</h2>
            <p style="color:var(--text-secondary); margin-bottom:1.5rem; font-size:0.9rem">Update core settings. Changes to team size will only affect new registrations.</p>
            <div class="form-group">
                <label>Tournament Name</label>
                <input type="text" id="edit_tourn_name" class="form-control" value="${name}">
            </div>
            <div class="form-group">
                <label>Players per Team</label>
                <input type="number" id="edit_tourn_size" class="form-control" value="${teamSize}" min="2">
            </div>
            <div style="display:flex; gap:10px; margin-top:1.5rem;">
                <button class="btn" style="flex:1; border-color:var(--border-color); color:var(--text-secondary);" onclick="app.closeModal()">Cancel</button>
                <button class="btn btn-primary" style="flex:1" onclick="app.doUpdateTournament(${tid})">Save Changes</button>
            </div>
        `;
        this.openModal(html);
    },

    async doUpdateTournament(tid) {
        const name = document.getElementById('edit_tourn_name').value.trim();
        const size = parseInt(document.getElementById('edit_tourn_size').value) || 7;
        if(!name) return app.showAlert("Name cannot be empty.");

        try {
            const res = await fetch(`${API}/tournament.php?action=update_tournament`, {
                method:'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tournament_id: tid, name, team_size: size })
            });
            const data = await res.json();
            if(data.status === 'success') {
                this.closeModal();
                this.showAlert('✅ Tournament settings updated.');
                // Refresh list
                location.reload(); 
            } else {
                app.showAlert(data.message);
            }
        } catch(e) {
            app.showAlert('Network error updating tournament.');
        }
    },

    openModal(html) {
        document.getElementById('modalContent').innerHTML = html;
        document.getElementById('modalOverlay').classList.remove('hidden');
        document.body.classList.add('modal-open');
    },
    
    closeModal() {
        document.getElementById('modalOverlay').classList.add('hidden');
        document.body.classList.remove('modal-open');
    },

    showAlert(msg) {
        this.openModal(`
            <div style="text-align:center; padding: 1rem;">
                <h3 style="color:var(--accent-neon); margin-bottom:1rem;">Notice</h3>
                <p style="margin-bottom: 2rem;">${msg}</p>
                <button class="btn btn-primary" style="min-width: 120px;" onclick="app.closeModal()">OK</button>
            </div>
        `);
    }
};

window.onload = () => app.init();
