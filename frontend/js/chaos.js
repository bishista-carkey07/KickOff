window.chaosData = {
    stakes: {},
    prizePool: 0,
    
    render() {
        const main = document.getElementById('app');
        main.innerHTML = `
            <div class="glass-panel" style="max-width: 800px; margin: 0 auto;">
                <h2 style="color: var(--accent-neon); margin-bottom: 0.5rem;">Mode Chaos Calculator</h2>
                <p style="color: var(--text-secondary); margin-bottom: 2rem;">As per the PRD, this does not hold money. It calculates the fair distribution of a prize pool based on individual stakes.</p>
                
                <div class="form-group" style="display:flex; gap:10px; align-items:flex-end;">
                    <div style="flex:1">
                        <label>Player Name</label>
                        <input type="text" id="c_name" class="form-control" placeholder="e.g. John Doe">
                    </div>
                    <div style="flex:1">
                        <label>Stake Amount</label>
                        <input type="number" id="c_stake" class="form-control" placeholder="10">
                    </div>
                    <button class="btn btn-primary" onclick="chaosData.addStake()">Add Stake</button>
                </div>

                <div class="form-group" style="margin-top:2rem">
                    <label>Total Win Prize Pool to Distribute</label>
                    <input type="number" id="c_prize" class="form-control" placeholder="100" onchange="chaosData.updatePrize(this.value)">
                </div>

                <button class="btn btn-primary" style="width: 100%; margin-top: 1rem;" onclick="chaosData.calculate()">Calculate Distribution</button>

                <div id="chaosResults" style="margin-top: 2rem; border-top: 1px solid rgba(255,255,255,0.1); padding-top:1rem;">
                    <!-- Results Rendered Here -->
                </div>
            </div>
        `;
    },

    addStake() {
        const name = document.getElementById('c_name').value;
        const stake = parseFloat(document.getElementById('c_stake').value);
        if (name && stake > 0) {
            this.stakes[name] = stake;
            document.getElementById('c_name').value = '';
            document.getElementById('c_stake').value = '';
            // Silent addition or minor text could be added, but a blocking alert is annoying here.
            // Just updating the button or showing a tiny notification might be better, 
            // but we'll show a quick modal since they asked to fix the disappearing alerts.
            if(window.app && app.showAlert) app.showAlert(`${name} added with stake ${stake}`);
            else alert(`${name} added with stake ${stake}`);
        }
    },

    updatePrize(val) {
        this.prizePool = parseFloat(val);
    },

    async calculate() {
        this.prizePool = parseFloat(document.getElementById('c_prize').value);
        if (Object.keys(this.stakes).length === 0 || isNaN(this.prizePool) || this.prizePool <= 0) {
            if(window.app && app.showAlert) app.showAlert('Please add stakes and a valid prize pool.');
            else alert('Please add stakes and a valid prize pool.');
            return;
        }

        try {
            const res = await fetch('../backend/tournament.php?action=calculate_chaos', {
                method: 'POST',
                body: JSON.stringify({stakes: this.stakes, prize_pool: this.prizePool})
            });
            const data = await res.json();
            
            if(data.status === 'success') {
                let rHtml = `<h3 style="color:var(--accent-neon); margin-bottom:1rem;">Distribution breakdown</h3>`;
                rHtml += `<p>Total Team Bet: <strong>${data.total_bet}</strong> | Won Prize: <strong>${data.prize_pool}</strong></p>`;
                rHtml += `<table class="leaderboard"><tr><th>Player</th><th>Contributed %</th><th>Return Calculation</th></tr>`;
                
                for(let [pname, stats] of Object.entries(data.distribution)) {
                    rHtml += `<tr>
                        <td>${pname} (Bet: ${stats.bet})</td>
                        <td>${stats.percentage}</td>
                        <td style="color:var(--accent-neon); font-weight:bold;">${stats.payout}</td>
                    </tr>`;
                }
                rHtml += `</table>`;
                document.getElementById('chaosResults').innerHTML = rHtml;
                
                // Clear state so the next calculation starts fresh
                this.stakes = {};
                document.getElementById('c_prize').value = '';

            } else {
                if(window.app && app.showAlert) app.showAlert(data.message);
                else alert(data.message);
            }
        } catch(e) {
            console.error('Calculation error', e);
        }
    }
};
