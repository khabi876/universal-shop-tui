/// Exact integer minor-unit monetary arithmetic (e.g. 100 paisa = 1.00 PKR).
/// Never uses floating-point math for financial totals, taxes, or balances.

pub fn parse_minor(input: &str) -> Result<i64, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Ok(0);
    }
    let (negative, unsigned) = if let Some(rest) = trimmed.strip_prefix('-') {
        (true, rest)
    } else {
        (false, trimmed)
    };
    let mut parts = unsigned.split('.');
    let int_part = parts.next().unwrap_or("0");
    let frac_part = parts.next().unwrap_or("");
    if parts.next().is_some() {
        return Err(format!("Invalid amount: '{trimmed}'"));
    }
    if !int_part.chars().all(|c| c.is_ascii_digit())
        || !frac_part.chars().all(|c| c.is_ascii_digit())
    {
        return Err(format!("Invalid amount: '{trimmed}'"));
    }
    if frac_part.len() > 2 {
        return Err("Amount supports at most 2 decimal places.".to_string());
    }
    let whole: i64 = if int_part.is_empty() {
        0
    } else {
        int_part.parse().map_err(|_| "Amount overflow".to_string())?
    };
    let frac: i64 = match frac_part.len() {
        0 => 0,
        1 => frac_part.parse::<i64>().unwrap_or(0) * 10,
        2 => frac_part.parse::<i64>().unwrap_or(0),
        _ => unreachable!(),
    };
    let total = whole
        .checked_mul(100)
        .and_then(|v| v.checked_add(frac))
        .ok_or_else(|| "Amount overflow".to_string())?;
    Ok(if negative { -total } else { total })
}

pub fn format_money(minor: i64, currency: &str) -> String {
    let neg = minor < 0;
    let abs = minor.unsigned_abs();
    let major = abs / 100;
    let frac = abs % 100;
    let s = major.to_string();
    let mut grouped = String::with_capacity(s.len() + s.len() / 3);
    for (i, ch) in s.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            grouped.push(',');
        }
        grouped.push(ch);
    }
    let major_fmt: String = grouped.chars().rev().collect();
    if neg {
        format!("-{currency} {major_fmt}.{frac:02}")
    } else {
        format!("{currency} {major_fmt}.{frac:02}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_formats_exact_minor_units() {
        assert_eq!(parse_minor("1500").unwrap(), 150000);
        assert_eq!(parse_minor("125.5").unwrap(), 12550);
        assert_eq!(parse_minor("42.05").unwrap(), 4205);
        assert_eq!(parse_minor("-10.25").unwrap(), -1025);
        assert!(parse_minor("12.345").is_err());
        assert_eq!(format_money(150050, "PKR"), "PKR 1,500.50");
        assert_eq!(format_money(-2500, "PKR"), "-PKR 25.00");
    }
}
