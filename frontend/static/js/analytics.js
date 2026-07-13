// Analytics page: charts built from /api/stats

const SERIES_COLOR = '#2a78d6'; // validated: 4.4:1 on white
const GRID_COLOR = '#eceff3';
const TEXT_COLOR = '#4b5563';

async function initAnalytics() {
    protectPage();

    let stats;
    try {
        const response = await apiRequest('/api/stats');
        stats = await response.json();
    } catch (error) {
        showError('Не удалось загрузить статистику');
        return;
    }

    renderTiles(stats);
    renderLessonsChart(stats.lessons_by_week);
    if (stats.role === 'tutor') {
        if (stats.earnings_total > 0 || stats.earnings_by_week.some(w => w.earned > 0)) {
            renderEarningsChart(stats.earnings_by_week);
        }
        if (stats.students.length) {
            renderStudentsChart(stats.students);
        }
    }
    renderTable(stats);
}

function tile(title, value, hint) {
    return `
        <div class="dashboard-card">
            <h3 style="font-size: 0.9rem; color: #6b7280;">${title}</h3>
            <p style="font-size: 2rem; font-weight: 700; margin: 0.25rem 0;">${value}</p>
            ${hint ? `<p style="color: #6b7280; margin: 0;"><small>${hint}</small></p>` : ''}
        </div>
    `;
}

function renderTiles(s) {
    const tiles = [];
    tiles.push(tile('Проведено уроков', s.lessons_completed));
    tiles.push(tile('Запланировано', s.lessons_scheduled));

    if (s.role === 'tutor') {
        const assigned = s.students.reduce((a, st) => a + st.homework_assigned, 0);
        const submitted = s.students.reduce((a, st) => a + st.homework_submitted, 0);
        tiles.push(tile('Домашки сданы', `${submitted}/${assigned}`, 'по всем ученикам'));
        tiles.push(tile('Заработано за 30 дней', `${s.earnings_30d.toLocaleString('ru-RU')} ₽`,
            `всего: ${s.earnings_total.toLocaleString('ru-RU')} ₽${s.lessons_missed ? ` · пропусков: ${s.lessons_missed}` : ''}`));
    } else {
        tiles.push(tile('Домашки сданы', `${s.homework_submitted}/${s.homework_assigned}`));
        tiles.push(tile('Цели выполнены', `${s.goals_completed}/${s.goals_total}`));
    }

    document.getElementById('stat-tiles').innerHTML = tiles.join('');
}

const baseScales = {
    x: {
        grid: { display: false },
        ticks: { color: TEXT_COLOR }
    },
    y: {
        beginAtZero: true,
        grid: { color: GRID_COLOR },
        border: { display: false },
        ticks: { color: TEXT_COLOR, precision: 0 }
    }
};

function renderLessonsChart(weeks) {
    new Chart(document.getElementById('lessons-chart'), {
        type: 'bar',
        data: {
            labels: weeks.map(w => w.week),
            datasets: [{
                data: weeks.map(w => w.lessons),
                backgroundColor: SERIES_COLOR,
                borderRadius: { topLeft: 4, topRight: 4 },
                maxBarThickness: 32,
                categoryPercentage: 0.6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.parsed.y} ур.`
                    }
                }
            },
            scales: baseScales
        }
    });
}

function renderEarningsChart(weeks) {
    document.getElementById('earnings-chart-card').style.display = 'block';
    new Chart(document.getElementById('earnings-chart'), {
        type: 'bar',
        data: {
            labels: weeks.map(w => w.week),
            datasets: [{
                data: weeks.map(w => w.earned),
                backgroundColor: SERIES_COLOR,
                borderRadius: { topLeft: 4, topRight: 4 },
                maxBarThickness: 32,
                categoryPercentage: 0.6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => ` ${ctx.parsed.y.toLocaleString('ru-RU')} ₽`
                    }
                }
            },
            scales: baseScales
        }
    });
}

function renderStudentsChart(students) {
    document.getElementById('students-chart-card').style.display = 'block';
    const canvas = document.getElementById('students-chart');
    canvas.parentElement.style.height = `${Math.max(120, students.length * 44 + 60)}px`;

    new Chart(canvas, {
        type: 'bar',
        data: {
            labels: students.map(s => s.full_name),
            datasets: [{
                data: students.map(s =>
                    s.homework_assigned ? Math.round(100 * s.homework_submitted / s.homework_assigned) : 0
                ),
                backgroundColor: SERIES_COLOR,
                borderRadius: { topRight: 4, bottomRight: 4 },
                maxBarThickness: 24,
                categoryPercentage: 0.6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: ctx => {
                            const s = students[ctx.dataIndex];
                            return ` ${ctx.parsed.x}% (${s.homework_submitted} из ${s.homework_assigned})`;
                        }
                    }
                }
            },
            scales: {
                x: { ...baseScales.y, max: 100, ticks: { ...baseScales.y.ticks, callback: v => v + '%' } },
                y: { ...baseScales.x, grid: { display: false } }
            }
        }
    });
}

function renderTable(s) {
    let html = `
        <table style="width: 100%; border-collapse: collapse;">
            <tr><th style="text-align: left; padding: 4px;">Неделя</th>
                <th style="text-align: right; padding: 4px;">Уроков</th></tr>
            ${s.lessons_by_week.map(w =>
                `<tr><td style="padding: 4px;">${w.week}</td>
                     <td style="text-align: right; padding: 4px;">${w.lessons}</td></tr>`
            ).join('')}
        </table>
    `;
    if (s.role === 'tutor' && s.students.length) {
        html += `
            <table style="width: 100%; border-collapse: collapse; margin-top: 1rem;">
                <tr>
                    <th style="text-align: left; padding: 4px;">Ученик</th>
                    <th style="text-align: right; padding: 4px;">Домашки</th>
                    <th style="text-align: right; padding: 4px;">Цели</th>
                    <th style="text-align: right; padding: 4px;">Баланс</th>
                    <th style="text-align: right; padding: 4px;">Ставка</th>
                    <th style="text-align: right; padding: 4px;">Заработано</th>
                </tr>
                ${s.students.map(st => `
                    <tr>
                        <td style="padding: 4px;">${st.full_name}</td>
                        <td style="text-align: right; padding: 4px;">${st.homework_submitted}/${st.homework_assigned}</td>
                        <td style="text-align: right; padding: 4px;">${st.goals_completed}/${st.goals_total}</td>
                        <td style="text-align: right; padding: 4px;">${st.balance}</td>
                        <td style="text-align: right; padding: 4px;">${st.rate} ₽</td>
                        <td style="text-align: right; padding: 4px;">${st.earned.toLocaleString('ru-RU')} ₽</td>
                    </tr>
                `).join('')}
            </table>
        `;
    }
    document.getElementById('data-table').innerHTML = html;
}

document.addEventListener('DOMContentLoaded', initAnalytics);
