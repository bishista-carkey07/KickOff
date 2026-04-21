window.bracket = {
    rosterCache: {},
    matchDataCache: {},   // matchId → full match object

    async fetchAndRenderBracket(tournId, containerId, tournName) {
        try {
            const [bRes, rRes] = await Promise.all([
                fetch(`${API}/tournament.php?action=get_bracket&tournament_id=${tournId}&_t=${Date.now()}`, { credentials:'same-origin', cache:'no-store' }),
                fetch(`${API}/tournament.php?action=get_roster&tournament_id=${tournId}&_t=${Date.now()}`,  { credentials:'same-origin', cache:'no-store' })
            ]);
            const [bData, rData] = await Promise.all([bRes.json(), rRes.json()]);

            if (rData.status === 'success') {
                rData.teams.forEach(t => { this.rosterCache[t.id] = t; });
            }

            if (bData.status === 'success') {
                // Fetch live match state to overlay on bracket
                const lRes  = await fetch(`${API}/live.php?action=get_live&_t=${Date.now()}`, { credentials:'same-origin', cache:'no-store' });
                const lData = await lRes.json();
                this._liveMatches = {};
                if (lData.status === 'success') {
                    lData.matches.forEach(m => this._liveMatches[m.id] = m);
                }
                this.renderBracket(bData, containerId, tournName);
            } else {
                const target = document.getElementById(containerId);
                if (target) target.innerHTML = `<div class="glass-panel" style="margin-top:1rem;"><p style="color:var(--danger);font-weight:700;">Unable to load tie sheet: ${bData.message || 'Unknown error'}</p></div>`;
            }
        } catch(e) { console.error('Bracket error:', e); }
    },

    renderBracket(data, containerId, tournName) {
        const target = document.getElementById(containerId);
        if (!target) return;
        this._injectStyles();

        const { rounds, round_labels, total_rounds } = data;
        const isAdmin = app.user && app.user.role === 'admin';

        let cols = '';
        rounds.forEach((matches, idx) => {
            const r        = idx + 1;
            const label    = round_labels[r] || `Round ${r}`;
            const isFinal  = (r === total_rounds);
            const isExtra  = label.includes('Extra Matches');
            const mCount   = matches.length;

            if (isExtra) {
                const real = matches.filter(m => m.team1 && m.team2);
                if (real.length === 0) return;
                const byeCount = mCount - real.length;
                let cards = '';
                real.forEach(m => { cards += this._matchCard(m, isFinal, r, false, isAdmin); });
                cols += `<div class="bkt-col">
                            <div class="bkt-label">${label}</div>
                            <div class="bkt-matches bkt-matches-extra" style="--mc:${mCount};">
                                <div class="bkt-spacer" style="flex:${byeCount} 0 0;"></div>
                                ${cards}
                            </div>
                         </div>`;
                if (!isFinal) cols += `<div class="bkt-gap" style="--mc:${mCount};">${this._connectors(mCount)}</div>`;
                return;
            }

            let cards = '';
            matches.forEach(m => { cards += this._matchCard(m, isFinal, r, false, isAdmin); });

            cols += `<div class="bkt-col">
                        <div class="bkt-label">${label}</div>
                        <div class="bkt-matches" style="--mc:${mCount};">${cards}</div>
                     </div>`;
            if (!isFinal) cols += `<div class="bkt-gap" style="--mc:${mCount};">${this._connectors(mCount)}</div>`;
        });

        let championHtml = '';
        if (rounds.length > 0 && rounds[total_rounds - 1] && rounds[total_rounds - 1][0]) {
            const finalMatch = rounds[total_rounds - 1][0];
            if (finalMatch.status === 'completed' && finalMatch.winner) {
                const isT1 = finalMatch.team1 && String(finalMatch.team1.id) === String(finalMatch.winner);
                const isT2 = finalMatch.team2 && String(finalMatch.team2.id) === String(finalMatch.winner);
                let championName = isT1 ? finalMatch.team1.name : (isT2 ? finalMatch.team2.name : 'Unknown');
                
                championHtml = `
                    <div style="margin-top:1.5rem; padding:1rem; background:linear-gradient(135deg, rgba(0,245,160,0.1), rgba(0,0,0,0.4)); border:2px solid var(--accent-neon); border-radius:12px; text-align:center; box-shadow:0 0 15px rgba(0,245,160,0.15);">
                        <h2 style="color:var(--accent-neon); margin:0; font-size:1.3rem; text-shadow:0 0 10px rgba(0,245,160,0.5); letter-spacing: 1px;">🏆 TOURNAMENT CHAMPION 🏆</h2>
                        <h1 style="color:#fff; font-size:2.2rem; margin:0.3rem 0 0 0; text-transform:uppercase; letter-spacing:2px;">${championName}</h1>
                    </div>
                `;
            }
        }

        target.innerHTML = `
            <div class="glass-panel" style="margin-top:1.5rem; overflow-x:auto;">
                <h3 style="color:var(--accent-neon);margin-bottom:1.5rem;">🏆 ${tournName}</h3>
                <div class="bkt-wrapper">${cols}</div>
                ${championHtml}
            </div>`;
    },

    _matchCard(m, isFinal, roundIndex, hidden = false, isAdmin = false) {
        const t1w = m.winner && m.team1 && String(m.winner) === String(m.team1.id);
        const t2w = m.winner && m.team2 && String(m.winner) === String(m.team2.id);
        const liveMatch = this._liveMatches && this._liveMatches[m.id];
        const isLive = !!liveMatch;
        
        let isTimeUp = false;
        if (isLive && liveMatch.started_at) {
            const config = app.MATCH_CONFIG || { FIRST_HALF: 5, HT_DURATION: 2, SECOND_HALF: 5 };
            const total = config.FIRST_HALF + config.HT_DURATION + config.SECOND_HALF;
            const elapsed = (Date.now() - parseInt(liveMatch.started_at)) / 60000;
            if (elapsed >= total) isTimeUp = true;
        }

        // Live/Finished badge
        let liveBadge = '';
        if (isLive) {
            liveBadge = isTimeUp 
                ? `<div class="bkt-live-badge bkt-finished-badge">🏁 FINISHED</div>` 
                : `<div class="bkt-live-badge">🔴 LIVE</div>`;
        }

        const done    = m.status === 'completed';
        const hasBoth = m.team1 && m.team2;
        const baseCls = isFinal ? 'bkt-match bkt-match-final' : 'bkt-match';
        const liveBorder = (isLive && !isTimeUp) ? ' bkt-match-live' : (isTimeUp ? ' bkt-match-finished' : '');
        const cls = hidden ? `${baseCls} bkt-match-bye` : (baseCls + liveBorder);
        
        const dataM = (hidden || !m.team1 || !m.team2) ? '{}' : JSON.stringify({
            id: m.id, t1: m.team1?.name||'TBD', t2: m.team2?.name||'TBD',
            t1id: m.team1?.id, t2id: m.team2?.id,
            hasBoth, done, isLive, winner: m.winner
        });

        // Admin overlay buttons - FIXED: Added declaration
        let adminBtns = '';
        if (!hidden && isAdmin && hasBoth) {
            if (!done && !isLive) {
                adminBtns = `
                    <button class="bkt-btn-live" onclick="bracket.goLive(${m.id})">▶ Live</button>
                    <button class="bkt-btn-win"  onclick="bracket.pickWinner(${m.id},${m.team1?.id},'${m.team1?.name.replace(/'/g,"\\'")}',${m.team2?.id},'${m.team2?.name.replace(/'/g,"\\'")}')">Set Winner</button>
                `;
            } else if (isLive) {
                const label = isTimeUp ? '🏁 End Match' : '🔴 Manage';
                adminBtns = `
                    <button class="bkt-btn-live ${isTimeUp ? 'bkt-btn-finished' : 'bkt-btn-live-active'}" onclick="app.navigate('live-matches')">${label}</button>
                `;
            }
        }
        const rowWithPopup = (team, isWin, score, showScore) => {
            const rowCls  = `bkt-team${isWin ? ' bkt-win' : ''}${!team ? ' bkt-tbd' : ''}`;
            const name = team ? team.name : (roundIndex === 1 ? 'TBD' : 'Winner prev round');
            const sc   = (showScore && team) ? `<span class="bkt-sc">${score}</span>` : '';
            const tid  = team ? `data-team-id="${team.id}"` : '';
            
            // Team name click opens roster popup
            const popupAttr = team ? `onclick="bracket._popupByTeams(${m.team1?.id},'${m.team1?.name}',${m.team2?.id},'${m.team2?.name}')"` : '';
            
            return `<div class="${rowCls}" ${tid} ${popupAttr} title="Click to view roster"><span class="bkt-tn">${name}</span>${sc}</div>`;
        };

        // Admin Reset button for finished matches
        let resetBtn = '';
        if (!hidden && isAdmin && done && !isLive) {
            resetBtn = `<button class="bkt-btn-reset" onclick="bracket.resetMatch(${m.id})" title="Undo result and reset match">↺ Reset</button>`;
        }

        return `<div class="${cls}" data-full='${JSON.stringify(dataM).replace(/'/g,"&#39;")}'>
                    ${liveBadge}
                    ${rowWithPopup(m.team1, t1w, m.score1, done)}
                    ${rowWithPopup(m.team2, t2w, m.score2, done)}
                    <div class="bkt-admin-bar">
                        ${adminBtns}
                        ${resetBtn}
                    </div>
                </div>`;
    },

    async goLive(matchId) {
        if (!confirm('Start this match LIVE now?')) return;
        try {
            const res  = await fetch(`${API}/live.php?action=go_live`, {
                method:'POST', credentials:'same-origin',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify({match_id: matchId})
            });
            const data = await res.json();
            if (data.status === 'success') {
                app._updateLiveNav && app._updateLiveNav();
                // Navigate directly to Live Matches so admin can manage the game
                app.navigate('live-matches');
            } else {
                app.showAlert('Error: ' + data.message);
            }
        } catch(e) {
            app.showAlert('Network error going live.');
        }
    },

    pickWinner(matchId, t1id, t1name, t2id, t2name) {
        app.openModal(`
            <div style="text-align:center; padding:1rem;">
                <h3 style="color:var(--accent-neon);margin-bottom:1.2rem;">Select Winner</h3>
                <p style="color:var(--text-secondary);margin-bottom:1.5rem;">Choose the winning team for this match. The winner advances to the next round.</p>
                <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap;">
                    <button class="btn btn-primary" style="min-width:160px;font-size:1rem;"
                        onclick="bracket._confirmWinner(${matchId},${t1id},'${t1name}')">
                        🏆 ${t1name}
                    </button>
                    <button class="btn btn-primary" style="min-width:160px;font-size:1rem;"
                        onclick="bracket._confirmWinner(${matchId},${t2id},'${t2name}')">
                        🏆 ${t2name}
                    </button>
                </div>
                <button class="btn" style="margin-top:1.5rem;" onclick="app.closeModal()">Cancel</button>
            </div>
        `);
    },

    async _confirmWinner(matchId, winnerId, winnerName) {
        app.closeModal();
        try {
            const res  = await fetch(`${API}/live.php?action=set_winner`, {
                method:'POST', credentials:'same-origin',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify({match_id: matchId, winner_id: winnerId})
            });
            const data = await res.json();
            if (data.status === 'success') {
                // Show result with immediate Undo option
                app.openModal(`
                    <div style="text-align:center; padding:1.2rem;">
                        <div style="font-size:2.8rem; margin-bottom:0.4rem;">🏆</div>
                        <h3 style="color:var(--accent-neon); margin-bottom:0.4rem;">${winnerName} Wins!</h3>
                        <p style="color:var(--text-secondary); margin-bottom:1.5rem; font-size:0.9rem;">They advance to the next round.</p>
                        <div style="display:flex; gap:1rem; justify-content:center; flex-wrap:wrap;">
                            <button class="btn btn-primary" style="min-width:130px; font-size:0.95rem;"
                                onclick="app.closeModal(); app.navigate('alpha');">✓ Confirm</button>
                            <button class="btn" style="min-width:130px; font-size:0.95rem; border-color:var(--danger); color:var(--danger);"
                                onclick="app.closeModal(); bracket.resetMatch(${matchId});">↺ Undo</button>
                        </div>
                    </div>
                `);
            } else {
                app.showAlert('Error: ' + data.message);
            }
        } catch(e) { app.showAlert('Network error setting winner.'); }
    },

    async resetMatch(matchId) {
        if (!confirm('Undo winner selection and reset this match to Pending? \nThis will also wipe recorded scores/goals for this match.')) return;
        try {
            const res = await fetch(`${API}/live.php?action=reset_match`, {
                method:'POST', credentials:'same-origin',
                headers:{'Content-Type':'application/json'},
                body: JSON.stringify({match_id: matchId})
            });
            const data = await res.json();
            if (data.status === 'success') {
                app.showAlert('✅ Match has been reset. You can now restart it or select a different winner.');
                setTimeout(() => app.navigate('alpha'), 300);
            } else {
                app.showAlert('Error: ' + data.message);
            }
        } catch(e) { app.showAlert('Network error resetting match.'); }
    },

    _connectors(mCount) {
        let html = '';
        for (let i = 0; i < mCount; i += 2) html += `<div class="bkt-conn"></div>`;
        return html;
    },

    _popupByTeams(t1id, t1name, t2id, t2name) {
        const buildTeam = (id, name) => {
            if (!id) return `<p style="color:var(--text-secondary);">TBD</p>`;
            const team = this.rosterCache[id];
            if (!team) return `<p style="color:var(--text-secondary);">No roster data.</p>`;
            const rows = (team.players || []).map(p =>
                `<tr>
                    <td><strong>${p.display_name}</strong></td>
                    <td style="color:var(--accent-neon)">${p.position}</td>
                    <td>${p.total_goals || 0}</td>
                    <td>${p.total_assists || 0}</td>
                </tr>`
            ).join('') || `<tr><td colspan="4" class="text-center">No players.</td></tr>`;
            return `<h4 style="color:var(--accent-neon);margin:1rem 0 0.5rem;">Team: ${team.name}</h4>
                    <table class="leaderboard" style="width:100%;margin-bottom:1rem;">
                        <tr><th>Player</th><th>Pos</th><th>G</th><th>A</th></tr>
                        ${rows}
                    </table>`;
        };

        app.openModal(`
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.5rem;gap:8px;">
                <h3 style="color:var(--text-primary);margin:0;">${t1name||'TBD'} <span style="color:var(--danger);">vs</span> ${t2name||'TBD'}</h3>
                <button class="btn" style="padding:2px 10px;line-height:1;" onclick="app.closeModal()">✕</button>
            </div>
            ${buildTeam(t1id, t1name)}
            ${buildTeam(t2id, t2name)}
            <div style="text-align:right;margin-top:0.6rem;">
                <button class="btn btn-primary" style="min-width:100px;" onclick="app.closeModal()">Close</button>
            </div>
        `);
    },

    _injectStyles() {
        if (document.getElementById('bkt-css')) return;
        const s = document.createElement('style');
        s.id = 'bkt-css';
        s.textContent = `
        .bkt-wrapper { display:flex; align-items:stretch; gap:0; padding:14px 4px 8px; min-width:max-content; }
        .bkt-col { display:flex; flex-direction:column; min-width:185px; }
        .bkt-label { text-align:center; color:var(--accent-neon); font-size:0.75rem; font-weight:600;
                     letter-spacing:0.08em; text-transform:uppercase; padding:4px 8px; margin-bottom:6px;
                     border-bottom:1px solid rgba(0,245,160,0.2); }
        .bkt-matches { display:flex; flex-direction:column; justify-content:space-around; flex:1; gap:10px; padding:6px 0; }
        .bkt-matches-extra { justify-content:flex-start; gap:0; }
        .bkt-spacer { flex-shrink:0; }
        .bkt-match-bye { visibility:hidden; pointer-events:none; }
        .bkt-match { border:1px solid rgba(255,255,255,0.1); border-radius:8px; overflow:hidden;
                     cursor:pointer; transition:border-color .2s, transform .2s;
                     background:linear-gradient(180deg,rgba(255,255,255,0.05),rgba(255,255,255,0.025));
                     position:relative; }
        .bkt-match:hover { border-color:var(--accent-neon); transform:translateY(-1px); }
        .bkt-match-final { border-color:rgba(245,158,11,0.5); box-shadow:0 0 12px rgba(245,158,11,0.18); }
        .bkt-match-live { border-color:rgba(255,50,50,0.7) !important; box-shadow:0 0 14px rgba(255,50,50,0.3) !important; animation:pulseLive 2s infinite; }
        .bkt-match-finished { border-color:rgba(255,255,255,0.2) !important; box-shadow:0 0 10px rgba(255,255,255,0.05) !important; }
        @keyframes pulseLive { 0%,100%{box-shadow:0 0 8px rgba(255,50,50,0.3)} 50%{box-shadow:0 0 20px rgba(255,50,50,0.6)} }
        .bkt-live-badge { background:rgba(255,50,50,0.85); color:#fff; font-size:0.65rem; font-weight:800;
                          letter-spacing:1px; padding:2px 6px; position:absolute; top:4px; right:4px; border-radius:3px; }
        .bkt-finished-badge { background:rgba(100,116,139,0.9); }
        .bkt-team { display:flex; justify-content:space-between; align-items:center;
                    padding:8px 12px; font-size:0.85rem; border-bottom:1px solid rgba(255,255,255,0.05); }
        .bkt-team:last-child { border-bottom:none; }
        .bkt-win { background:rgba(0,245,160,0.12); color:var(--accent-neon); font-weight:700; }
        .bkt-tbd { color:var(--text-secondary); font-style:italic; }
        .bkt-tn { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:115px; }
        .bkt-sc { font-weight:bold; color:var(--accent-neon); margin-left:8px; min-width:16px; text-align:right; }
        .bkt-admin-bar { display:flex; gap:4px; padding:4px 6px; background:rgba(0,0,0,0.3);
                         border-top:1px solid rgba(255,255,255,0.06); }
        .bkt-btn-live { flex:1; background:rgba(255,50,50,0.8); border:none; color:#fff; font-size:0.72rem;
                        font-weight:700; padding:4px 6px; border-radius:4px; cursor:pointer;
                        transition:background .2s; letter-spacing:0.5px; }
        .bkt-btn-live:hover { background:rgba(255,50,50,1); }
        .bkt-btn-live-active { background:rgba(255,80,80,0.9); animation:pulseLive 1.5s infinite; }
        .bkt-btn-finished { background:rgba(71,85,105,0.9); border:1px solid rgba(255,255,255,0.1); }
        .bkt-btn-finished:hover { background:rgba(100,116,139,1); }
        .bkt-btn-win { flex:1; background:rgba(0,245,160,0.15); border:1px solid rgba(0,245,160,0.4);
                       color:var(--accent-neon); font-size:0.72rem; font-weight:700; padding:4px 6px;
                       border-radius:4px; cursor:pointer; transition:background .2s; }
        .bkt-btn-win:hover { background:rgba(0,245,160,0.3); }
        .bkt-btn-reset { flex:1; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15);
                         color:var(--text-secondary); font-size:0.72rem; font-weight:700; padding:4px 6px;
                         border-radius:4px; cursor:pointer; transition:all .2s; }
        .bkt-btn-reset:hover { background:rgba(255,255,255,0.1); border-color:var(--danger); color:var(--danger); }
        /* Connectors */
        .bkt-gap { display:flex; flex-direction:column; justify-content:space-around; width:28px; flex:0 0 28px; padding:4px 0; }
        .bkt-conn { flex:1; display:flex; flex-direction:column; justify-content:space-around; }
        .bkt-conn::before,.bkt-conn::after { content:''; display:block; flex:1;
                             border-right:2px solid rgba(0,245,160,0.25); }
        .bkt-conn::before { border-top:2px solid rgba(0,245,160,0.25); border-radius:0 5px 0 0; }
        .bkt-conn::after  { border-bottom:2px solid rgba(0,245,160,0.25); border-radius:0 0 5px 0; }
        /* Live match section */
        .live-match-card { background:linear-gradient(145deg,rgba(25,10,10,0.95),rgba(30,8,8,0.9));
                           border:2px solid rgba(255,50,50,0.5); border-radius:14px; padding:1.5rem;
                           margin-bottom:1.5rem; position:relative; overflow:hidden;
                           box-shadow:0 0 30px rgba(255,50,50,0.15); }
        .live-match-card::before { content:''; position:absolute; inset:0;
                                   background:radial-gradient(ellipse at top,rgba(255,30,30,0.06),transparent 70%);
                                   pointer-events:none; }
        .live-scoreboard { display:flex; align-items:center; justify-content:center; gap:1.5rem;
                           margin:1rem 0; flex-wrap:wrap; }
        .live-team-name { font-size:1.3rem; font-weight:800; color:var(--text-primary); text-align:center; min-width:100px; }
        .live-score-box { font-size:3rem; font-weight:900; color:#fff;
                          background:rgba(0,0,0,0.5); padding:0.3rem 1rem; border-radius:10px;
                          border:2px solid rgba(255,50,50,0.4); letter-spacing:6px; min-width:130px; text-align:center; }
        .live-clock { text-align:center; font-size:1rem; font-weight:700; letter-spacing:2px; margin-bottom:0.5rem; }
        .live-clock .minute { color:#ff5050; font-size:1.8rem; }
        .live-clock .ht-badge { background:rgba(245,158,11,0.2); color:#f59e0b; border:1px solid rgba(245,158,11,0.4);
                                 padding:4px 16px; border-radius:20px; font-size:0.9rem; letter-spacing:2px; }
        .live-clock .ft-badge { background:rgba(0,245,160,0.1); color:var(--accent-neon); border:1px solid var(--border-glow);
                                 padding:4px 16px; border-radius:20px; font-size:0.9rem; letter-spacing:2px; }
        .goal-log { margin-top:0.8rem; max-height:160px; overflow-y:auto; }
        .goal-entry { display:flex; align-items:center; gap:8px; padding:5px 8px; border-radius:6px;
                      background:rgba(255,255,255,0.04); margin-bottom:4px; font-size:0.85rem; }
        .goal-entry .gmin { color:#ff7070; font-weight:700; min-width:30px; }
        .goal-entry .gscore { color:var(--accent-neon); margin-left:auto; font-weight:700; }
        .add-goal-form { margin-top:1rem; border-top:1px solid rgba(255,255,255,0.08); padding-top:1rem; }
        `;
        document.head.appendChild(s);
    }
};
