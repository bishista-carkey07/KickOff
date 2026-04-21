window.dragdrop = {
    init() {
        const subPool = document.getElementById('subPool');
        const activeTeam = document.getElementById('activeTeam');
        if (!subPool || !activeTeam) return;

        // Populate mock draggables for testing without DB state
        // In production, these are fetched via player.php where is_sub = 1 or team_id = NULL
        const mockSubs = [
            { id: 99, name: "Waitlist Player A", pos: "FW" },
            { id: 100, name: "Waitlist Player B", pos: "DF" }
        ];

        subPool.innerHTML += mockSubs.map(s => this.createDraggable(s)).join('');
        this.addDragListeners();
    },

    createDraggable(player) {
        return `<div class="draggable-player" draggable="true" data-id="${player.id}">
            <strong>${player.name}</strong> <small style="color:var(--text-secondary)">(${player.pos})</small>
        </div>`;
    },

    addDragListeners() {
        const draggables = document.querySelectorAll('.draggable-player');
        const containers = document.querySelectorAll('.drop-zone');

        draggables.forEach(drv => {
            drv.addEventListener('dragstart', () => {
                drv.classList.add('dragging');
            });
            drv.addEventListener('dragend', () => {
                drv.classList.remove('dragging');
            });
        });

        containers.forEach(container => {
            container.addEventListener('dragover', e => {
                e.preventDefault();
                container.classList.add('active');
            });
            
            container.addEventListener('dragleave', e => {
                container.classList.remove('active');
            });

            container.addEventListener('drop', async e => {
                e.preventDefault();
                container.classList.remove('active');
                const draggable = document.querySelector('.dragging');
                if (draggable) {
                    container.appendChild(draggable);
                    const pid = draggable.getAttribute('data-id');
                    const targetZone = container.id; // 'subPool' or 'activeTeam'
                    
                    // Ajax request to update state
                    const t_id = (targetZone === 'activeTeam') ? 1 : null; // Mocking team ID 1 for active
                    try {
                        const res = await fetch('../backend/admin.php?action=assign_substitute', {
                            method: 'POST',
                            body: JSON.stringify({player_id: pid, team_id: t_id, tournament_id: 1})
                        });
                        const data = await res.json();
                        // console.log("Drag Update Status:", data);
                    } catch(err) {
                        console.error(err);
                    }
                }
            });
        });
    }
};
