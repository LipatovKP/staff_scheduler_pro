class StaffScheduler {
    constructor() {
        this.year = new Date().getFullYear();
        this.employees = new Map();
        this.patterns = new Map();
        this.schedules = new Map();
        this.selectedEmployee = null;
        this.selectedDate = null;
        this.currentView = 'month';
        this.currentMonth = new Date().getMonth();
        this.currentPatternSequence = [];
        this.editingPattern = null;
        this.legendHtml = '';

        this.init();
        this.loadLastSession();
    }

    init() {
        this.bindEvents();
        this.initializeDefaultPatterns();
        this.renderYear();
    }

    bindEvents() {
        // Year navigation
        document.getElementById('prevYearBtn').addEventListener('click', () => this.changeYear(-1));
        document.getElementById('nextYearBtn').addEventListener('click', () => this.changeYear(1));

        // View controls
        document.getElementById('monthViewBtn').addEventListener('click', () => this.setView('month'));
        document.getElementById('quarterViewBtn').addEventListener('click', () => this.setView('quarter'));

        // Employee management
        document.getElementById('addEmployeeBtn').addEventListener('click', () => this.addEmployee());
        document.getElementById('employeeNameInput').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.addEmployee();
        });

        // Pattern management
        document.getElementById('addPatternBtn').addEventListener('click', () => this.openPatternModal());

        // Modal controls
        document.getElementById('savePatternBtn').addEventListener('click', () => this.savePattern());
        document.getElementById('cancelPatternBtn').addEventListener('click', () => this.closePatternModal());
        document.getElementById('saveShiftBtn').addEventListener('click', () => this.saveShiftChange());
        document.getElementById('cancelShiftBtn').addEventListener('click', () => this.closeShiftModal());
        document.getElementById('clearShiftBtn').addEventListener('click', () => this.clearShiftValue());

        // Pattern builder
        document.getElementById('addDayBtn').addEventListener('click', () => this.addToPattern('Д'));
        document.getElementById('addNightBtn').addEventListener('click', () => this.addToPattern('Н'));
        document.getElementById('addOffBtn').addEventListener('click', () => this.addToPattern('В'));
        document.getElementById('clearPatternBtn').addEventListener('click', () => this.clearPattern());

        // File operations
        document.getElementById('saveBtn').addEventListener('click', () => this.saveToFile());
        document.getElementById('loadBtn').addEventListener('click', () => this.loadFromFile());
        document.getElementById('exportBtn').addEventListener('click', () => this.exportToExcel());
        document.getElementById('newScheduleBtn').addEventListener('click', () => this.newSchedule());
        document.getElementById('fileInput').addEventListener('change', (e) => this.handleFileLoad(e));

        // Close modals on background click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    modal.classList.remove('active');
                }
            });
        });
    }

    initializeDefaultPatterns() {
        const defaultPatterns = [
            { name: 'Стандарт', sequence: ['Д', 'Д', 'В', 'Н', 'Н', 'В', 'В', 'В'] },
            { name: '2/2 День', sequence: ['Д', 'Д', 'В', 'В'] },
            { name: '2/2 Ночь', sequence: ['Н', 'Н', 'В', 'В'] },
            { name: '5/2', sequence: ['Д', 'Д', 'Д', 'Д', 'Д', 'В', 'В'] }
        ];

        defaultPatterns.forEach(pattern => {
            this.patterns.set(pattern.name, pattern.sequence);
        });

        this.renderPatterns();
    }

    addEmployee() {
        const nameInput = document.getElementById('employeeNameInput');
        const name = nameInput.value.trim();

        if (!name) {
            alert('Введите имя сотрудника');
            return;
        }

        if (this.employees.has(name)) {
            alert('Сотрудник с таким именем уже существует');
            return;
        }

        const employee = {
            id: Date.now().toString(),
            name: name,
            pattern: null,
            patternStartDate: null,
            vacation: new Set()
        };

        this.employees.set(name, employee);
        this.schedules.set(name, new Map());

        nameInput.value = '';
        this.renderEmployees();
        this.renderYear();
    }

    deleteEmployee(name) {
        if (confirm(`Удалить сотрудника "${name}"?`)) {
            this.employees.delete(name);
            this.schedules.delete(name);

            if (this.selectedEmployee === name) {
                this.selectedEmployee = null;
            }

            this.renderEmployees();
            this.renderYear();
        }
    }

    selectEmployee(name) {
        this.selectedEmployee = name;
        this.renderEmployees();
    }

    applyPatternToEmployee(employeeName, patternName, startDate) {
        const employee = this.employees.get(employeeName);
        const pattern = this.patterns.get(patternName);

        if (!employee || !pattern) return;

        employee.pattern = patternName;
        employee.patternStartDate = startDate;

        this.generateScheduleFromPattern(employeeName);
        this.renderYear();
    }

    generateScheduleFromPattern(employeeName) {
        const employee = this.employees.get(employeeName);
        if (!employee.pattern || !employee.patternStartDate) return;

        const pattern = this.patterns.get(employee.pattern);
        const startDate = new Date(employee.patternStartDate);
        startDate.setHours(0, 0, 0, 0);

        const schedule = new Map();
        const yearStart = new Date(this.year, 0, 1);
        const yearEnd = new Date(this.year, 11, 31);

        const patternLength = pattern.length;

        for (let d = new Date(yearStart); d <= yearEnd; d.setDate(d.getDate() + 1)) {
            const dateStr = this.formatDate(d);
            const daysFromStart = Math.floor((d - startDate) / (1000 * 60 * 60 * 24));

            if (daysFromStart >= 0) {
                const patternIndex = daysFromStart % patternLength;
                schedule.set(dateStr, pattern[patternIndex]);
            }
        }

        this.schedules.set(employeeName, schedule);
    }

    getShiftForDate(employeeName, date) {
        const schedule = this.schedules.get(employeeName);
        const dateStr = this.formatDate(date);

        // Check vacation first
        const employee = this.employees.get(employeeName);
        if (employee && employee.vacation.has(dateStr)) {
            return 'О';
        }

        return schedule ? schedule.get(dateStr) || '' : '';
    }

    setShiftForDate(employeeName, date, shift) {
        if (!this.schedules.has(employeeName)) {
            this.schedules.set(employeeName, new Map());
        }

        const schedule = this.schedules.get(employeeName);
        const dateStr = this.formatDate(date);

        if (shift === 'О') {
            const employee = this.employees.get(employeeName);
            employee.vacation.add(dateStr);
        } else if (shift === '') {
            // Удаляем значение из расписания
            schedule.delete(dateStr);
            // Также удаляем из отпуска, если там было
            const employee = this.employees.get(employeeName);
            employee.vacation.delete(dateStr);
        } else {
            schedule.set(dateStr, shift);
            // Удаляем из отпуска, если там было
            const employee = this.employees.get(employeeName);
            employee.vacation.delete(dateStr);
        }
    }

    clearShiftValue() {
        if (!this.selectedEmployee || !this.selectedDate) return;

        this.setShiftForDate(this.selectedEmployee, this.selectedDate, '');

        // Анимированное обновление ячейки
        this.renderYear();

        // Подсветка измененной ячейки
        setTimeout(() => {
            const dateStr = this.formatDate(this.selectedDate);
            const cells = document.querySelectorAll('td');
            cells.forEach(cell => {
                if (cell.title && cell.title.includes(dateStr)) {
                    cell.style.transition = 'all 0.3s';
                    cell.style.transform = 'scale(1.1)';
                    setTimeout(() => {
                        cell.style.transform = 'scale(1)';
                    }, 200);
                }
            });
        }, 100);

        this.closeShiftModal();
    }

    openShiftModal(employeeName, date) {
        this.selectedEmployee = employeeName;
        this.selectedDate = date;

        const currentShift = this.getShiftForDate(employeeName, date);
        const select = document.getElementById('shiftSelect');
        select.value = currentShift || '';

        // Добавляем информацию о дате в модальное окно
        const modalTitle = document.querySelector('#shiftModal h3');
        const dateStr = this.formatDate(date);

        modalTitle.innerHTML = `
            Изменить смену<br>
            <small style="font-size: 0.875rem; color: var(--gray-600);">
                ${employeeName} - ${dateStr}
            </small>
        `;

        document.getElementById('shiftModal').classList.add('active');
    }

    closeShiftModal() {
        document.getElementById('shiftModal').classList.remove('active');
        this.selectedDate = null;
    }

    saveShiftChange() {
        if (!this.selectedEmployee || !this.selectedDate) return;

        const shift = document.getElementById('shiftSelect').value;
        this.setShiftForDate(this.selectedEmployee, this.selectedDate, shift);

        // Анимированное обновление ячейки
        this.renderYear();

        // Подсветка измененной ячейки
        setTimeout(() => {
            const dateStr = this.formatDate(this.selectedDate);
            const cells = document.querySelectorAll('td');
            cells.forEach(cell => {
                if (cell.title && cell.title.includes(dateStr)) {
                    cell.style.transition = 'all 0.3s';
                    cell.style.transform = 'scale(1.1)';
                    setTimeout(() => {
                        cell.style.transform = 'scale(1)';
                    }, 200);
                }
            });
        }, 100);

        this.closeShiftModal();
    }

    openPatternModal(patternName = null) {
        this.editingPattern = patternName;
        const modal = document.getElementById('patternModal');
        const nameInput = document.getElementById('patternNameInput');

        if (patternName) {
            nameInput.value = patternName;
            const sequence = this.patterns.get(patternName);
            this.currentPatternSequence = [...sequence];
        } else {
            nameInput.value = '';
            this.currentPatternSequence = [];
        }

        this.renderPatternSequence();
        modal.classList.add('active');
    }

    closePatternModal() {
        document.getElementById('patternModal').classList.remove('active');
        this.editingPattern = null;
        this.currentPatternSequence = [];
    }

    addToPattern(shift) {
        this.currentPatternSequence.push(shift);
        this.renderPatternSequence();
    }

    clearPattern() {
        this.currentPatternSequence = [];
        this.renderPatternSequence();
    }

    renderPatternSequence() {
        const container = document.getElementById('patternSequence');
        container.innerHTML = '';

        this.currentPatternSequence.forEach(shift => {
            const badge = document.createElement('span');
            badge.className = `pattern-badge ${shift}`;
            badge.textContent = this.getShiftName(shift);
            container.appendChild(badge);
        });
    }

    savePattern() {
        const name = document.getElementById('patternNameInput').value.trim();

        if (!name) {
            alert('Введите название паттерна');
            return;
        }

        if (this.currentPatternSequence.length === 0) {
            alert('Добавьте хотя бы один элемент в паттерн');
            return;
        }

        this.patterns.set(name, [...this.currentPatternSequence]);
        this.renderPatterns();
        this.closePatternModal();
    }

    deletePattern(name) {
        if (confirm(`Удалить паттерн "${name}"?`)) {
            this.patterns.delete(name);

            // Remove pattern from employees using it
            this.employees.forEach(employee => {
                if (employee.pattern === name) {
                    employee.pattern = null;
                    employee.patternStartDate = null;
                }
            });

            this.renderPatterns();
            this.renderYear();
        }
    }

    renderEmployees() {
        const container = document.getElementById('employeesList');
        container.innerHTML = '';

        if (this.employees.size === 0) {
            container.innerHTML = '<div style="padding: 1rem; text-align: center; color: var(--gray-500);">Нет сотрудников</div>';
            return;
        }

        const sortedEmployees = Array.from(this.employees.entries()).sort((a, b) => a[0].localeCompare(b[0]));

        sortedEmployees.forEach(([name, employee]) => {
            const div = document.createElement('div');
            div.className = `employee-item ${this.selectedEmployee === name ? 'selected' : ''}`;

            div.innerHTML = `
                <span onclick="scheduler.selectEmployee('${name}')">${name}</span>
                <div class="employee-actions">
                    <button onclick="scheduler.showPatternSelector('${name}')" title="Применить паттерн">
                        <i class="fas fa-calendar-plus"></i>
                    </button>
                    <button onclick="scheduler.deleteEmployee('${name}')" title="Удалить">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;

            container.appendChild(div);
        });
    }

    renderPatterns() {
        const container = document.getElementById('patternsList');
        container.innerHTML = '';

        if (this.patterns.size === 0) {
            container.innerHTML = '<div style="padding: 1rem; text-align: center; color: var(--gray-500);">Нет паттернов</div>';
            return;
        }

        const sortedPatterns = Array.from(this.patterns.entries()).sort((a, b) => a[0].localeCompare(b[0]));

        sortedPatterns.forEach(([name, sequence]) => {
            const div = document.createElement('div');
            div.className = 'pattern-item';

            const preview = sequence.slice(0, 8).map(s => this.getShiftName(s)).join(' → ');

            div.innerHTML = `
                <div class="pattern-name">${name}</div>
                <div class="pattern-preview">${preview}${sequence.length > 8 ? '...' : ''}</div>
                <div class="employee-actions">
                    <button onclick="scheduler.openPatternModal('${name}')" title="Редактировать">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="scheduler.deletePattern('${name}')" title="Удалить">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;

            container.appendChild(div);
        });
    }

    showPatternSelector(employeeName) {
        const patterns = Array.from(this.patterns.keys());
        if (patterns.length === 0) {
            alert('Сначала создайте хотя бы один паттерн');
            return;
        }

        const patternSelect = document.createElement('select');
        patternSelect.className = 'form-control';
        patterns.sort().forEach(pattern => {
            const option = document.createElement('option');
            option.value = pattern;
            option.textContent = pattern;
            patternSelect.appendChild(option);
        });

        const dateInput = document.createElement('input');
        dateInput.type = 'date';
        dateInput.className = 'form-control';
        dateInput.value = this.formatDate(new Date());

        const modal = document.createElement('div');
        modal.className = 'modal active';
        modal.innerHTML = `
            <div class="modal-content">
                <h3>Применить паттерн для ${employeeName}</h3>
                <div style="margin: 1rem 0;">
                    <label style="display: block; margin-bottom: 0.5rem;">Паттерн:</label>
                    ${patternSelect.outerHTML}
                </div>
                <div style="margin: 1rem 0;">
                    <label style="display: block; margin-bottom: 0.5rem;">Начать с даты:</label>
                    ${dateInput.outerHTML}
                </div>
                <div class="modal-actions">
                    <button class="btn btn-primary" onclick="scheduler.confirmApplyPattern('${employeeName}', this)">Применить</button>
                    <button class="btn btn-secondary" onclick="this.closest('.modal').remove()">Отмена</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Закрытие по клику на фон
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
            }
        });
    }

    confirmApplyPattern(employeeName, button) {
        const modal = button.closest('.modal');
        const select = modal.querySelector('select');
        const dateInput = modal.querySelector('input[type="date"]');

        const patternName = select.value;
        const startDate = dateInput.value;

        if (!startDate) {
            alert('Выберите дату начала');
            return;
        }

        this.applyPatternToEmployee(employeeName, patternName, startDate);
        modal.remove();
    }

    renderLegend() {
        this.legendHtml = `
            <div class="schedule-legend">
                <div class="legend-item">
                    <div class="legend-color day"></div>
                    <span>Дневная смена</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color night"></div>
                    <span>Ночная смена</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color off"></div>
                    <span>Выходной</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color vacation"></div>
                    <span>Отпуск</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color current"></div>
                    <span>Текущий день</span>
                </div>
                <div class="legend-item">
                    <div class="legend-color empty"></div>
                    <span>Не задано</span>
                </div>
            </div>
        `;
    }

    calculateMonthStatistics() {
        const stats = new Map();
        const daysInMonth = new Date(this.year, this.currentMonth + 1, 0).getDate();

        const sortedEmployees = Array.from(this.employees.entries()).sort((a, b) => a[0].localeCompare(b[0]));

        sortedEmployees.forEach(([name, employee]) => {
            let days = 0, nights = 0, offs = 0, vacations = 0, empty = 0;

            for (let day = 1; day <= daysInMonth; day++) {
                const date = new Date(this.year, this.currentMonth, day);
                const shift = this.getShiftForDate(name, date);

                switch(shift) {
                    case 'Д': days++; break;
                    case 'Н': nights++; break;
                    case 'В': offs++; break;
                    case 'О': vacations++; break;
                    case '': empty++; break;
                }
            }

            const total = days + nights;
            stats.set(name, { total, days, nights, offs, vacations, empty });
        });

        return stats;
    }

    renderStatistics() {
        const stats = this.calculateMonthStatistics();

        let html = `
            <div class="statistics-panel">
                <h3>
                    <i class="fas fa-chart-bar"></i>
                    Статистика за ${this.getMonthName(this.currentMonth)} ${this.year}
                </h3>
                <div class="statistics-table-wrapper">
                    <table class="statistics-table">
                        <thead>
                            <tr>
                                <th>Сотрудник</th>
                                <th>Всего смен</th>
                                <th>Дневные</th>
                                <th>Ночные</th>
                                <th>Выходные</th>
                                <th>Отпуск</th>
                                <th>Не задано</th>
                            </tr>
                        </thead>
                        <tbody>
        `;

        if (stats.size === 0) {
            html += `
                <tr>
                    <td colspan="7" style="text-align: center; padding: 1rem; color: var(--gray-500);">
                        Нет данных для отображения
                    </td>
                </tr>
            `;
        } else {
            let totalDays = 0, totalNights = 0, totalOffs = 0, totalVacations = 0, totalEmpty = 0, totalShifts = 0;

            stats.forEach((stat, name) => {
                html += `
                    <tr>
                        <td class="employee-name-stat">${name}</td>
                        <td class="stat-number">${stat.total}</td>
                        <td class="stat-number stat-day">${stat.days}</td>
                        <td class="stat-number stat-night">${stat.nights}</td>
                        <td class="stat-number stat-off">${stat.offs}</td>
                        <td class="stat-number stat-vacation">${stat.vacations}</td>
                        <td class="stat-number stat-empty">${stat.empty}</td>
                    </tr>
                `;

                totalShifts += stat.total;
                totalDays += stat.days;
                totalNights += stat.nights;
                totalOffs += stat.offs;
                totalVacations += stat.vacations;
                totalEmpty += stat.empty;
            });

            // Добавляем строку с итогами
            html += `
                <tr class="statistics-total">
                    <td><strong>ИТОГО</strong></td>
                    <td class="stat-number"><strong>${totalShifts}</strong></td>
                    <td class="stat-number"><strong>${totalDays}</strong></td>
                    <td class="stat-number"><strong>${totalNights}</strong></td>
                    <td class="stat-number"><strong>${totalOffs}</strong></td>
                    <td class="stat-number"><strong>${totalVacations}</strong></td>
                    <td class="stat-number"><strong>${totalEmpty}</strong></td>
                </tr>
            `;
        }

        html += `
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        return html;
    }

    getMonthName(month) {
        const months = [
            'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
            'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
        ];
        return months[month];
    }

    renderYear() {
        const container = document.getElementById('scheduleGrid');
        const yearDisplay = document.getElementById('currentYearDisplay');
        yearDisplay.textContent = this.year;

        // Добавляем легенду
        this.renderLegend();

        if (this.currentView === 'month') {
            this.renderMonthView(container);
        } else {
            this.renderQuarterView(container);
        }
    }

    renderMonthView(container) {
        const months = [
            'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
            'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
        ];

        const month = months[this.currentMonth];
        const daysInMonth = new Date(this.year, this.currentMonth + 1, 0).getDate();
        const today = new Date();
        const currentDateStr = this.formatDate(today);

        let html = this.legendHtml;

        // Добавляем навигацию по месяцам
        html += `
            <div class="month-navigation">
                <button class="month-nav-btn" onclick="scheduler.changeMonth(-1)">
                    <i class="fas fa-chevron-left"></i> Предыдущий месяц
                </button>
                <h3>${month} ${this.year}</h3>
                <button class="month-nav-btn" onclick="scheduler.changeMonth(1)">
                    Следующий месяц <i class="fas fa-chevron-right"></i>
                </button>
                <button class="month-nav-btn" onclick="scheduler.goToToday()">
                    <i class="fas fa-calendar-day"></i> Сегодня
                </button>
            </div>
        `;

        if (this.employees.size === 0) {
            html += '<div style="padding: 2rem; text-align: center; color: var(--gray-500);">Добавьте сотрудников для отображения графика</div>';
            container.innerHTML = html;
            return;
        }

        html += '<div style="overflow: auto; max-height: calc(100vh - 400px);">';
        html += '<table class="schedule-table"><thead><tr>';
        html += '<th>Сотрудник</th>';

        // Добавляем дни недели
        for (let day = 1; day <= daysInMonth; day++) {
            const date = new Date(this.year, this.currentMonth, day);
            const weekDay = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][date.getDay()];
            const isWeekend = date.getDay() === 0 || date.getDay() === 6;

            html += `<th style="${isWeekend ? 'color: #ef4444;' : ''}">
                ${day}<br><small>${weekDay}</small>
            </th>`;
        }

        // Добавляем колонку со статистикой
        html += '<th style="background: var(--gray-200);">Всего смен</th>';
        html += '</tr></thead><tbody>';

        const sortedEmployees = Array.from(this.employees.entries()).sort((a, b) => a[0].localeCompare(b[0]));
        const stats = this.calculateMonthStatistics();

        sortedEmployees.forEach(([name, employee]) => {
            html += `<tr><td class="employee-name-cell">${name}</td>`;

            for (let day = 1; day <= daysInMonth; day++) {
                const date = new Date(this.year, this.currentMonth, day);
                const dateStr = this.formatDate(date);
                const shift = this.getShiftForDate(name, date);
                const shiftClass = shift ? `shift-${shift}` : 'shift-empty';
                const shiftName = shift ? this.getShiftName(shift) : 'Не задано';
                const isWeekend = date.getDay() === 0 || date.getDay() === 6;
                const isCurrentDate = dateStr === currentDateStr;

                const additionalClass = isCurrentDate ? 'current-date' : '';
                const weekendAttr = isWeekend ? 'data-weekend="true"' : '';

                html += `<td class="${shiftClass} ${additionalClass}" 
                             ${weekendAttr}
                             onclick="scheduler.openShiftModal('${name}', new Date(${this.year}, ${this.currentMonth}, ${day}))" 
                             title="${shiftName}${isCurrentDate ? ' (Сегодня)' : ''}">
                    ${shift || '—'}
                </td>`;
            }

            // Добавляем статистику по сотруднику
            const stat = stats.get(name);
            html += `<td class="statistics-cell">
                <div class="employee-stats">
                    <span class="stat-badge stat-total">${stat.total}</span>
                    <span class="stat-detail">Д:${stat.days} Н:${stat.nights}</span>
                </div>
            </td>`;

            html += '</tr>';
        });

        html += '</tbody></table></div>';

        // Добавляем панель статистики
        html += this.renderStatistics();

        container.innerHTML = html;
    }

    renderQuarterView(container) {
        const quarters = ['I квартал', 'II квартал', 'III квартал', 'IV квартал'];
        const quarterMonths = [
            [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11]
        ];

        const today = new Date();
        const currentDateStr = this.formatDate(today);

        let html = this.legendHtml;

        if (this.employees.size === 0) {
            html += '<div style="padding: 2rem; text-align: center; color: var(--gray-500);">Добавьте сотрудников для отображения графика</div>';
            container.innerHTML = html;
            return;
        }

        html += '<div style="overflow: auto; max-height: calc(100vh - 300px);">';
        html += '<div style="display: grid; gap: 2rem;">';

        quarterMonths.forEach((months, index) => {
            const monthNames = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];

            html += `<div><h3>${quarters[index]} ${this.year}</h3>`;
            html += '<div style="overflow-x: auto;">';
            html += '<table class="schedule-table"><thead><tr>';
            html += '<th>Сотрудник</th>';

            months.forEach(month => {
                const daysInMonth = new Date(this.year, month + 1, 0).getDate();

                for (let day = 1; day <= daysInMonth; day++) {
                    const date = new Date(this.year, month, day);
                    const weekDay = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'][date.getDay()];
                    const isWeekend = date.getDay() === 0 || date.getDay() === 6;

                    html += `<th style="${isWeekend ? 'color: #ef4444;' : ''}">
                        ${day}<br><small>${monthNames[month]} ${weekDay}</small>
                    </th>`;
                }
            });

            html += '</tr></thead><tbody>';

            const sortedEmployees = Array.from(this.employees.entries()).sort((a, b) => a[0].localeCompare(b[0]));

            sortedEmployees.forEach(([name, employee]) => {
                html += `<tr><td class="employee-name-cell">${name}</td>`;

                months.forEach(month => {
                    const daysInMonth = new Date(this.year, month + 1, 0).getDate();

                    for (let day = 1; day <= daysInMonth; day++) {
                        const date = new Date(this.year, month, day);
                        const dateStr = this.formatDate(date);
                        const shift = this.getShiftForDate(name, date);
                        const shiftClass = shift ? `shift-${shift}` : 'shift-empty';
                        const shiftName = shift ? this.getShiftName(shift) : 'Не задано';
                        const isCurrentDate = dateStr === currentDateStr;

                        const additionalClass = isCurrentDate ? 'current-date' : '';

                        html += `<td class="${shiftClass} ${additionalClass}" 
                                     onclick="scheduler.openShiftModal('${name}', new Date(${this.year}, ${month}, ${day}))" 
                                     title="${shiftName}${isCurrentDate ? ' (Сегодня)' : ''}">
                            ${shift || '—'}
                        </td>`;
                    }
                });

                html += '</tr>';
            });

            html += '</tbody></table></div></div>';
        });

        html += '</div></div>';
        container.innerHTML = html;
    }

    changeMonth(delta) {
        this.currentMonth += delta;

        if (this.currentMonth < 0) {
            this.currentMonth = 11;
            this.year--;
        } else if (this.currentMonth > 11) {
            this.currentMonth = 0;
            this.year++;
        }

        this.renderYear();
    }

    goToToday() {
        const today = new Date();
        this.year = today.getFullYear();
        this.currentMonth = today.getMonth();
        this.renderYear();
    }

    changeYear(delta) {
        this.year += delta;
        this.renderYear();
    }

    setView(view) {
        this.currentView = view;

        document.getElementById('monthViewBtn').classList.remove('active');
        document.getElementById('quarterViewBtn').classList.remove('active');
        document.getElementById(view + 'ViewBtn').classList.add('active');

        this.renderYear();
    }

    getShiftName(shift) {
        const names = {
            'Д': 'День',
            'Н': 'Ночь',
            'В': 'Выходной',
            'О': 'Отпуск'
        };
        return names[shift] || shift;
    }

    formatDate(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    saveToFile() {
        const data = {
            version: '1.0',
            year: this.year,
            employees: Array.from(this.employees.entries()).map(([name, emp]) => [
                name,
                {
                    ...emp,
                    vacation: Array.from(emp.vacation)
                }
            ]),
            patterns: Array.from(this.patterns.entries()),
            schedules: Array.from(this.schedules.entries()).map(([name, schedule]) => [
                name,
                Array.from(schedule.entries())
            ])
        };

        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = `schedule_${this.year}_${this.formatDate(new Date())}.json`;
        a.click();

        URL.revokeObjectURL(url);

        // Save to localStorage as last session
        localStorage.setItem('lastSchedule', json);
    }

    loadFromFile() {
        document.getElementById('fileInput').click();
    }

    handleFileLoad(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                this.loadData(data);
            } catch (error) {
                alert('Ошибка загрузки файла: ' + error.message);
            }
        };
        reader.readAsText(file);

        event.target.value = '';
    }

    loadLastSession() {
        const lastSession = localStorage.getItem('lastSchedule');
        if (lastSession) {
            try {
                const data = JSON.parse(lastSession);
                this.loadData(data);
            } catch (error) {
                console.error('Error loading last session:', error);
            }
        }
    }

    loadData(data) {
        if (data.version && data.employees && data.patterns) {
            this.year = data.year || new Date().getFullYear();
            this.currentMonth = new Date().getMonth();

            // Восстанавливаем сотрудников
            this.employees = new Map();
            data.employees.forEach(([name, empData]) => {
                const employee = {
                    ...empData,
                    vacation: new Set(empData.vacation)
                };
                this.employees.set(name, employee);
            });

            // Восстанавливаем паттерны
            this.patterns = new Map(data.patterns);

            // Восстанавливаем расписания
            this.schedules = new Map();
            data.schedules.forEach(([name, scheduleArray]) => {
                this.schedules.set(name, new Map(scheduleArray));
            });

            this.renderEmployees();
            this.renderPatterns();
            this.renderYear();
        }
    }

    exportToExcel() {
        const wb = XLSX.utils.book_new();

        // Create schedule sheet
        const scheduleData = [['Сотрудник / Дата']];
        const yearStart = new Date(this.year, 0, 1);
        const yearEnd = new Date(this.year, 11, 31);

        // Add date headers
        for (let d = new Date(yearStart); d <= yearEnd; d.setDate(d.getDate() + 1)) {
            scheduleData[0].push(this.formatDate(d));
        }

        // Add employee rows
        const sortedEmployees = Array.from(this.employees.entries()).sort((a, b) => a[0].localeCompare(b[0]));

        sortedEmployees.forEach(([name, employee]) => {
            const row = [name];

            for (let d = new Date(yearStart); d <= yearEnd; d.setDate(d.getDate() + 1)) {
                const shift = this.getShiftForDate(name, d);
                row.push(shift ? this.getShiftName(shift) : 'Не задано');
            }

            scheduleData.push(row);
        });

        const ws = XLSX.utils.aoa_to_sheet(scheduleData);
        XLSX.utils.book_append_sheet(wb, ws, 'График');

        // Create summary sheet
        const summaryData = [
            ['Сотрудник', 'Всего смен', 'Дневных', 'Ночных', 'Выходных', 'Отпуск', 'Не задано']
        ];

        sortedEmployees.forEach(([name, employee]) => {
            let days = 0, nights = 0, offs = 0, vacations = 0, empty = 0;

            for (let d = new Date(yearStart); d <= yearEnd; d.setDate(d.getDate() + 1)) {
                const shift = this.getShiftForDate(name, d);

                switch(shift) {
                    case 'Д': days++; break;
                    case 'Н': nights++; break;
                    case 'В': offs++; break;
                    case 'О': vacations++; break;
                    case '': empty++; break;
                }
            }

            const total = days + nights;
            summaryData.push([name, total, days, nights, offs, vacations, empty]);
        });

        const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
        XLSX.utils.book_append_sheet(wb, wsSummary, 'Статистика');

        // Create patterns sheet
        const patternsData = [['Название паттерна', 'Последовательность']];

        Array.from(this.patterns.entries()).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, sequence]) => {
            patternsData.push([name, sequence.map(s => this.getShiftName(s)).join(' → ')]);
        });

        const wsPatterns = XLSX.utils.aoa_to_sheet(patternsData);
        XLSX.utils.book_append_sheet(wb, wsPatterns, 'Паттерны');

        // Save file
        XLSX.writeFile(wb, `schedule_${this.year}_${this.formatDate(new Date())}.xlsx`);
    }

    newSchedule() {
        if (confirm('Создать новый график? Текущие данные будут потеряны.')) {
            this.employees.clear();
            this.schedules.clear();
            this.selectedEmployee = null;
            this.year = new Date().getFullYear();
            this.currentMonth = new Date().getMonth();

            this.renderEmployees();
            this.renderYear();
        }
    }
}

// Initialize application
const scheduler = new StaffScheduler();
window.scheduler = scheduler;