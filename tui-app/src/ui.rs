use crate::app::{App, InputMode, Screen};
use crate::db::db_path;
use crate::money::format_money;
use ratatui::layout::{Constraint, Direction, Layout, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, Borders, Clear, List, ListItem, Paragraph, Row, Table, Wrap};
use ratatui::Frame;

const ACCENT: Color = Color::Rgb(114, 201, 154); // #72C99A
const BG_DARK: Color = Color::Rgb(23, 27, 25); // #171B19
const SURFACE: Color = Color::Rgb(32, 38, 34); // #202622
const TEXT: Color = Color::Rgb(237, 242, 236); // #EDF2EC
const MUTED: Color = Color::Rgb(161, 173, 163); // #A1ADA3
const WARN: Color = Color::Rgb(224, 176, 92);
const DANGER: Color = Color::Rgb(226, 125, 125);

pub fn draw(frame: &mut Frame, app: &App) {
    let area = frame.area();
    frame.render_widget(Block::default().style(Style::default().bg(BG_DARK)), area);

    if !app.is_activated() {
        draw_activation_screen(frame, app, area);
        return;
    }

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(3),
            Constraint::Min(10),
            Constraint::Length(2),
        ])
        .split(area);

    draw_header(frame, app, chunks[0]);

    let body = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Length(20), Constraint::Min(40)])
        .split(chunks[1]);

    draw_sidebar(frame, app, body[0]);
    draw_main(frame, app, body[1]);
    draw_status_bar(frame, app, chunks[2]);

    if app.input_mode != InputMode::Normal {
        draw_modal(frame, app, area);
    }
}

fn draw_activation_screen(frame: &mut Frame, app: &App, area: Rect) {
    let box_area = centered_rect(68, 60, area);
    let block = Block::default()
        .title(" Universal Shop TUI — Terminal Activation Required ")
        .borders(Borders::ALL)
        .border_style(Style::default().fg(ACCENT))
        .style(Style::default().bg(SURFACE).fg(TEXT));
    frame.render_widget(block, box_area);

    let inner = Layout::default()
        .direction(Direction::Vertical)
        .margin(2)
        .constraints([
            Constraint::Length(3),
            Constraint::Length(3),
            Constraint::Length(3),
            Constraint::Length(3),
            Constraint::Length(3),
            Constraint::Min(1),
        ])
        .split(box_area);

    let intro = Paragraph::new(
        "First launch requires an admin-issued activation key verified online.\nLocal SQLite business data stays on this Windows PC.",
    )
    .style(Style::default().fg(MUTED))
    .wrap(Wrap { trim: true });
    frame.render_widget(intro, inner[0]);

    let fields = [
        ("Activation Key (XXXX-XXXX-XXXX-XXXX)", &app.activation_key_input),
        ("Terminal Name", &app.terminal_name_input),
        ("Central License API URL", &app.api_url_input),
    ];

    for (i, (label, val)) in fields.iter().enumerate() {
        let active = app.activation_focus == i;
        let b = Block::default()
            .title(*label)
            .borders(Borders::ALL)
            .border_style(Style::default().fg(if active { ACCENT } else { MUTED }));
        let p = Paragraph::new(val.as_str()).block(b).style(Style::default().fg(TEXT));
        frame.render_widget(p, inner[i + 1]);
    }

    let banner_color = if app.license_banner.starts_with("Error") || app.license_banner.starts_with("LOCKED") {
        DANGER
    } else {
        WARN
    };
    let msg = Paragraph::new(app.license_banner.as_str())
        .style(Style::default().fg(banner_color))
        .wrap(Wrap { trim: true });
    frame.render_widget(msg, inner[4]);

    let hint = Paragraph::new("Tab: Next Field  |  Enter: Activate Online  |  Esc: Quit")
        .style(Style::default().fg(MUTED));
    frame.render_widget(hint, inner[5]);
}

fn draw_header(frame: &mut Frame, app: &App, area: Rect) {
    let shop = app
        .entitlement
        .as_ref()
        .map(|e| e.shop_name.as_str())
        .unwrap_or("Universal Shop");
    let line = Line::from(vec![
        Span::styled(" UNIVERSAL SHOP TUI ", Style::default().fg(BG_DARK).bg(ACCENT).add_modifier(Modifier::BOLD)),
        Span::raw("  "),
        Span::styled(shop, Style::default().fg(TEXT).add_modifier(Modifier::BOLD)),
        Span::styled(format!("   |   DB: {}", db_path().display()), Style::default().fg(MUTED)),
    ]);
    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(Style::default().fg(ACCENT))
        .style(Style::default().bg(SURFACE));
    frame.render_widget(Paragraph::new(line).block(block), area);
}

fn draw_sidebar(frame: &mut Frame, app: &App, area: Rect) {
    let items: Vec<ListItem> = Screen::ALL
        .iter()
        .map(|s| {
            let active = *s == app.screen;
            let style = if active {
                Style::default().fg(BG_DARK).bg(ACCENT).add_modifier(Modifier::BOLD)
            } else {
                Style::default().fg(TEXT)
            };
            ListItem::new(format!(" {} ", s.label())).style(style)
        })
        .collect();
    let list = List::new(items).block(
        Block::default()
            .title(" Modules ")
            .borders(Borders::ALL)
            .border_style(Style::default().fg(MUTED))
            .style(Style::default().bg(SURFACE)),
    );
    frame.render_widget(list, area);
}

fn draw_main(frame: &mut Frame, app: &App, area: Rect) {
    let cur = app.currency();
    match app.screen {
        Screen::Dashboard => {
            let m = &app.metrics;
            let rows = vec![
                Row::new(vec!["Today's Sales".to_string(), format_money(m.today_sales_minor, &cur), format!("{} tx", m.today_count)]),
                Row::new(vec!["Total Revenue".to_string(), format_money(m.revenue_minor, &cur), String::new()]),
                Row::new(vec!["Gross Profit".to_string(), format_money(m.gross_profit_minor, &cur), "Revenue - COGS".into()]),
                Row::new(vec!["Expenses".to_string(), format_money(m.expenses_minor, &cur), String::new()]),
                Row::new(vec!["Net Profit".to_string(), format_money(m.net_profit_minor, &cur), "Gross - Expenses".into()]),
                Row::new(vec!["Products Active".to_string(), m.total_products.to_string(), format!("{} low stock", m.low_stock_count)]),
                Row::new(vec!["Inventory Cost Value".to_string(), format_money(m.inventory_cost_minor, &cur), String::new()]),
                Row::new(vec!["Udhaar Outstanding".to_string(), format_money(m.udhaar_minor, &cur), String::new()]),
            ];
            let table = Table::new(
                rows,
                [Constraint::Length(24), Constraint::Length(24), Constraint::Min(16)],
            )
            .header(Row::new(vec!["Metric", "Value", "Note"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
            .block(Block::default().title(" Dashboard (Live SQLite) ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE).fg(TEXT)));
            frame.render_widget(table, area);
        }
        Screen::Products | Screen::Inventory => {
            let rows: Vec<Row> = app
                .products
                .iter()
                .enumerate()
                .map(|(i, p)| {
                    let style = if i == app.selected_idx {
                        Style::default().fg(BG_DARK).bg(ACCENT)
                    } else if p.stock_qty <= p.min_stock_qty {
                        Style::default().fg(WARN)
                    } else {
                        Style::default().fg(TEXT)
                    };
                    Row::new(vec![
                        p.sku.clone(),
                        p.name.clone(),
                        format_money(p.price_minor, &cur),
                        format!("{} (min {})", p.stock_qty, p.min_stock_qty),
                    ])
                    .style(style)
                })
                .collect();
            let title = if app.screen == Screen::Products {
                " Products — [a] Add Product "
            } else {
                " Inventory — [+] Stock +1  [-] Stock -1 "
            };
            let table = Table::new(
                rows,
                [Constraint::Length(14), Constraint::Min(20), Constraint::Length(16), Constraint::Length(16)],
            )
            .header(Row::new(vec!["SKU", "Name", "Price", "Stock"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
            .block(Block::default().title(title).borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE)));
            frame.render_widget(table, area);
        }
        Screen::SalesPos => {
            let rows: Vec<Row> = app
                .sales
                .iter()
                .map(|s| {
                    Row::new(vec![
                        s.receipt_number.clone(),
                        s.customer_name.clone(),
                        s.payment_method.clone(),
                        format_money(s.total_minor, &cur),
                        format_money(s.balance_minor, &cur),
                    ])
                    .style(Style::default().fg(TEXT))
                })
                .collect();
            let table = Table::new(
                rows,
                [Constraint::Length(12), Constraint::Length(16), Constraint::Length(10), Constraint::Length(16), Constraint::Length(16)],
            )
            .header(Row::new(vec!["Receipt", "Customer", "Method", "Total", "Balance"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
            .block(Block::default().title(" Sales / POS — [n] New Sale ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE)));
            frame.render_widget(table, area);
        }
        Screen::Udhaar => {
            let rows: Vec<Row> = app
                .customers
                .iter()
                .enumerate()
                .map(|(i, c)| {
                    let style = if i == app.selected_idx {
                        Style::default().fg(BG_DARK).bg(ACCENT)
                    } else {
                        Style::default().fg(TEXT)
                    };
                    Row::new(vec![c.name.clone(), c.phone.clone(), format_money(c.balance_minor, &cur)]).style(style)
                })
                .collect();
            let table = Table::new(rows, [Constraint::Min(20), Constraint::Length(18), Constraint::Length(18)])
                .header(Row::new(vec!["Customer", "Phone", "Balance"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
                .block(Block::default().title(" Udhaar / Credit — [a] Add Customer  [p] Receive Payment ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE)));
            frame.render_widget(table, area);
        }
        Screen::Suppliers => {
            let rows: Vec<Row> = app
                .suppliers
                .iter()
                .map(|s| Row::new(vec![s.name.clone(), s.phone.clone(), format_money(s.outstanding_minor, &cur)]).style(Style::default().fg(TEXT)))
                .collect();
            let table = Table::new(rows, [Constraint::Min(20), Constraint::Length(18), Constraint::Length(18)])
                .header(Row::new(vec!["Supplier", "Phone", "Outstanding"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
                .block(Block::default().title(" Suppliers — [a] Add Supplier ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE)));
            frame.render_widget(table, area);
        }
        Screen::History => {
            let rows: Vec<Row> = app
                .audits
                .iter()
                .map(|a| Row::new(vec![a.created_at.chars().take(19).collect::<String>(), a.action.clone(), a.details.clone()]).style(Style::default().fg(TEXT)))
                .collect();
            let table = Table::new(rows, [Constraint::Length(20), Constraint::Length(20), Constraint::Min(20)])
                .header(Row::new(vec!["Timestamp", "Action", "Details"]).style(Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)))
                .block(Block::default().title(" Immutable Audit Log ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE)));
            frame.render_widget(table, area);
        }
        Screen::Settings => {
            let text = vec![
                Line::from(format!("Currency: {}", app.currency())),
                Line::from(format!("SQLite Path: {}", db_path().display())),
                Line::from(""),
                Line::from(Span::styled("Actions:", Style::default().fg(ACCENT).add_modifier(Modifier::BOLD))),
                Line::from("  [b] Create manual SQLite backup snapshot"),
                Line::from("  [i] Run PRAGMA integrity_check"),
                Line::from(""),
                Line::from("Local backups are created automatically before startup."),
            ];
            let p = Paragraph::new(text)
                .block(Block::default().title(" Backup & Settings ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE).fg(TEXT)))
                .wrap(Wrap { trim: false });
            frame.render_widget(p, area);
        }
        Screen::License => {
            let ent = app.entitlement.as_ref();
            let text = if let Some(e) = ent {
                vec![
                    Line::from(format!("Shop: {}", e.shop_name)),
                    Line::from(format!("Terminal ID: {}", e.terminal_id)),
                    Line::from(format!("Status: {}", e.status)),
                    Line::from(format!("Offline Grace Until: {}", e.offline_grace_until)),
                    Line::from(format!("Server: {}", app.api_url_input)),
                    Line::from(""),
                    Line::from(Span::styled("  [r] Re-verify online now", Style::default().fg(ACCENT))),
                ]
            } else {
                vec![Line::from("Not activated.")]
            };
            let p = Paragraph::new(text)
                .block(Block::default().title(" License Status ").borders(Borders::ALL).border_style(Style::default().fg(ACCENT)).style(Style::default().bg(SURFACE).fg(TEXT)))
                .wrap(Wrap { trim: false });
            frame.render_widget(p, area);
        }
    }
}

fn draw_status_bar(frame: &mut Frame, app: &App, area: Rect) {
    let msg_color = if app.status_is_error { DANGER } else { ACCENT };
    let text = Line::from(vec![
        Span::styled(format!(" {} ", app.status_msg), Style::default().fg(msg_color)),
        Span::styled("   |   1-9: Modules  ↑/↓: Select  q: Quit", Style::default().fg(MUTED)),
    ]);
    frame.render_widget(Paragraph::new(text).style(Style::default().bg(SURFACE)), area);
}

fn draw_modal(frame: &mut Frame, app: &App, area: Rect) {
    let popup = centered_rect(58, 52, area);
    frame.render_widget(Clear, popup);

    let (title, labels): (&str, Vec<&str>) = match app.input_mode {
        InputMode::AddProduct => (" Add Product ", vec!["Name", "SKU", "Price (PKR)", "Opening Stock"]),
        InputMode::NewSale => (" New Sale ", vec!["SKU or Barcode", "Quantity", "Method (cash/udhaar)"]),
        InputMode::AddCustomer => (" Add Customer ", vec!["Customer Name", "Phone"]),
        InputMode::UdhaarPayment => (" Receive Udhaar Payment ", vec!["Amount (PKR)"]),
        InputMode::AddSupplier => (" Add Supplier ", vec!["Supplier Name", "Phone"]),
        InputMode::Normal => return,
    };

    let block = Block::default()
        .title(title)
        .borders(Borders::ALL)
        .border_style(Style::default().fg(ACCENT))
        .style(Style::default().bg(SURFACE).fg(TEXT));
    frame.render_widget(block, popup);

    let mut constraints = vec![Constraint::Length(3); labels.len()];
    constraints.push(Constraint::Min(1));
    let inner = Layout::default()
        .direction(Direction::Vertical)
        .margin(1)
        .constraints(constraints)
        .split(popup);

    for (i, label) in labels.iter().enumerate() {
        let active = app.form_focus == i;
        let p = Paragraph::new(app.form_fields[i].as_str())
            .block(Block::default().title(*label).borders(Borders::ALL).border_style(Style::default().fg(if active { ACCENT } else { MUTED })))
            .style(Style::default().fg(TEXT));
        frame.render_widget(p, inner[i]);
    }
    let hint = Paragraph::new("Tab: Next  |  Enter: Save  |  Esc: Cancel").style(Style::default().fg(MUTED));
    frame.render_widget(hint, inner[labels.len()]);
}

fn centered_rect(percent_x: u16, percent_y: u16, r: Rect) -> Rect {
    let vert = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Percentage((100 - percent_y) / 2),
            Constraint::Percentage(percent_y),
            Constraint::Percentage((100 - percent_y) / 2),
        ])
        .split(r);
    Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Percentage((100 - percent_x) / 2),
            Constraint::Percentage(percent_x),
            Constraint::Percentage((100 - percent_x) / 2),
        ])
        .split(vert[1])[1]
}
