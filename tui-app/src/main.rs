mod app;
mod db;
mod license;
mod money;
mod ui;

use app::{App, InputMode, Screen};
use crossterm::event::{self, Event, KeyCode, KeyEventKind};
use crossterm::execute;
use crossterm::terminal::{
    disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen,
};
use db::ShopDb;
use ratatui::backend::CrosstermBackend;
use ratatui::Terminal;
use std::io;
use std::time::Duration;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let db = ShopDb::open_persistent()?;
    let mut app = App::new(db);

    enable_raw_mode()?;
    let mut stdout = io::stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;

    let res = run_event_loop(&mut terminal, &mut app);

    disable_raw_mode()?;
    execute!(terminal.backend_mut(), LeaveAlternateScreen)?;
    terminal.show_cursor()?;

    if let Err(err) = res {
        eprintln!("Universal Shop TUI error: {err}");
    }
    Ok(())
}

fn run_event_loop<B: ratatui::backend::Backend>(
    terminal: &mut Terminal<B>,
    app: &mut App,
) -> io::Result<()> {
    loop {
        terminal.draw(|f| ui::draw(f, app))?;

        if event::poll(Duration::from_millis(200))? {
            if let Event::Key(key) = event::read()? {
                if key.kind != KeyEventKind::Press {
                    continue;
                }
                handle_key(app, key.code);
            }
        }

        if app.should_quit {
            return Ok(());
        }
    }
}

fn handle_key(app: &mut App, code: KeyCode) {
    // Activation Gate
    if !app.is_activated() {
        match code {
            KeyCode::Esc => app.should_quit = true,
            KeyCode::Tab => app.activation_focus = (app.activation_focus + 1) % 3,
            KeyCode::Enter => app.submit_activation(),
            KeyCode::Backspace => {
                match app.activation_focus {
                    0 => { app.activation_key_input.pop(); }
                    1 => { app.terminal_name_input.pop(); }
                    _ => { app.api_url_input.pop(); }
                }
            }
            KeyCode::Char(c) => {
                match app.activation_focus {
                    0 => app.activation_key_input.push(c),
                    1 => app.terminal_name_input.push(c),
                    _ => app.api_url_input.push(c),
                }
            }
            _ => {}
        }
        return;
    }

    // Active Modal Form
    if app.input_mode != InputMode::Normal {
        let field_count = match app.input_mode {
            InputMode::AddProduct => 4,
            InputMode::NewSale => 3,
            InputMode::AddCustomer | InputMode::AddSupplier => 2,
            InputMode::UdhaarPayment => 1,
            InputMode::Normal => 0,
        };
        match code {
            KeyCode::Esc => app.input_mode = InputMode::Normal,
            KeyCode::Tab => app.form_focus = (app.form_focus + 1) % field_count.max(1),
            KeyCode::Enter => app.submit_form(),
            KeyCode::Backspace => {
                app.form_fields[app.form_focus].pop();
            }
            KeyCode::Char(c) => {
                app.form_fields[app.form_focus].push(c);
            }
            _ => {}
        }
        return;
    }

    // Normal Navigation
    match code {
        KeyCode::Char('q') => app.should_quit = true,
        KeyCode::Char('1') => { app.screen = Screen::Dashboard; app.selected_idx = 0; app.refresh_all(); }
        KeyCode::Char('2') => { app.screen = Screen::Products; app.selected_idx = 0; }
        KeyCode::Char('3') => { app.screen = Screen::Inventory; app.selected_idx = 0; }
        KeyCode::Char('4') => { app.screen = Screen::SalesPos; app.selected_idx = 0; }
        KeyCode::Char('5') => { app.screen = Screen::Udhaar; app.selected_idx = 0; }
        KeyCode::Char('6') => { app.screen = Screen::Suppliers; app.selected_idx = 0; }
        KeyCode::Char('7') => { app.screen = Screen::History; app.selected_idx = 0; app.refresh_all(); }
        KeyCode::Char('8') => { app.screen = Screen::Settings; app.selected_idx = 0; }
        KeyCode::Char('9') => { app.screen = Screen::License; app.selected_idx = 0; }
        KeyCode::Down => {
            let len = app.active_list_len();
            if len > 0 {
                app.selected_idx = (app.selected_idx + 1) % len;
            }
        }
        KeyCode::Up => {
            let len = app.active_list_len();
            if len > 0 {
                app.selected_idx = (app.selected_idx + len - 1) % len;
            }
        }
        KeyCode::Char('a') => match app.screen {
            Screen::Products => app.open_form(InputMode::AddProduct, ["", "", "0.00", "10"]),
            Screen::Udhaar => app.open_form(InputMode::AddCustomer, ["", "", "", ""]),
            Screen::Suppliers => app.open_form(InputMode::AddSupplier, ["", "", "", ""]),
            _ => {}
        },
        KeyCode::Char('n') => {
            if app.screen == Screen::SalesPos {
                app.open_form(InputMode::NewSale, ["", "1", "cash", ""]);
            }
        }
        KeyCode::Char('p') => {
            if app.screen == Screen::Udhaar {
                app.open_form(InputMode::UdhaarPayment, ["", "", "", ""]);
            }
        }
        KeyCode::Char('+') if app.screen == Screen::Inventory => {
            if let Some(p) = app.products.get(app.selected_idx).cloned() {
                match app.db.adjust_stock(&p.id, 1, "Quick TUI +1") {
                    Ok(q) => { app.refresh_all(); app.set_ok(format!("{} stock -> {q}", p.sku)); }
                    Err(e) => app.set_err(e),
                }
            }
        }
        KeyCode::Char('-') if app.screen == Screen::Inventory => {
            if let Some(p) = app.products.get(app.selected_idx).cloned() {
                match app.db.adjust_stock(&p.id, -1, "Quick TUI -1") {
                    Ok(q) => { app.refresh_all(); app.set_ok(format!("{} stock -> {q}", p.sku)); }
                    Err(e) => app.set_err(e),
                }
            }
        }
        KeyCode::Char('b') if app.screen == Screen::Settings => {
            match app.db.manual_backup() {
                Ok(p) => app.set_ok(format!("Backup saved: {}", p.display())),
                Err(e) => app.set_err(e),
            }
        }
        KeyCode::Char('i') if app.screen == Screen::Settings => {
            match app.db.integrity_check() {
                Ok(r) => app.set_ok(format!("PRAGMA integrity_check: {r}")),
                Err(e) => app.set_err(e),
            }
        }
        KeyCode::Char('r') if app.screen == Screen::License => {
            app.reverify_license();
        }
        _ => {}
    }
}
