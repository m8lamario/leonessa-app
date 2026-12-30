import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";

import { pitchPositions } from "@/features/fan/lib/pitch-layout";

import {
  formatMatchShareKickoff,
  matchShareShowsScore,
  matchShareStatusLabel,
  teamWeekShareResolvedNames,
  type FantaShareCardData,
  type LevelShareCardData,
  type MatchShareCardData,
  type MvpShareCardData,
  type ShareCardData,
  type ShareCardSponsor,
  type TeamWeekShareCardData,
  type WeekPlayerShareCardData,
} from "../lib/share-card-domain";
import { shareCardSponsorLogoSrc } from "../lib/share-card-logo";

function leonessaLogoSrc() {
  try {
    const bytes = readFileSync(join(process.cwd(), "public", "logo", "logo leonessa bianco.png"));
    return `data:image/png;base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

const LOGO_SRC = leonessaLogoSrc();
const DISPLAY = {
  fontSize: 52,
  fontWeight: 800,
  letterSpacing: 4,
  textTransform: "uppercase" as const,
  margin: 0,
  lineHeight: 1,
};

const frame = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column" as const,
  justifyContent: "space-between",
  padding: "64px",
  background: "linear-gradient(145deg, #131e52 0%, #071034 70%)",
  color: "#f4f7ff",
  fontFamily: "geist",
};

function SponsorFooter({ sponsor }: { sponsor: ShareCardSponsor }) {
  const label = sponsor.label.trim() || "Offerto da";
  const logoSrc = shareCardSponsorLogoSrc(sponsor.logoUrl);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        flexShrink: 0,
        gap: 16,
        width: "100%",
        height: 72,
        padding: "0 56px",
        borderTop: "1px solid rgba(155, 176, 255, 0.28)",
        background: "rgba(244, 247, 255, 0.06)",
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: 22,
          color: "#c5d2ff",
          letterSpacing: 1,
        }}
      >
        {logoSrc ? label : `${label} ${sponsor.name}`}
      </p>
      {logoSrc ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 160,
            height: 48,
            padding: "6px 12px",
            borderRadius: 999,
            background: "#ffffff",
          }}
        >
          {/* ImageResponse/satori: next/image is not available here. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            height={36}
            src={logoSrc}
            style={{ objectFit: "contain" }}
            width={136}
          />
        </div>
      ) : null}
    </div>
  );
}

function withSponsorFooter(inner: ReactNode, sponsor: ShareCardSponsor | null | undefined) {
  if (!sponsor) return inner;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(145deg, #131e52 0%, #071034 72%)",
      }}
    >
      <div style={{ display: "flex", flex: 1, minHeight: 0, width: "100%" }}>{inner}</div>
      <SponsorFooter sponsor={sponsor} />
    </div>
  );
}

const kicker = {
  fontSize: 28,
  letterSpacing: 4,
  textTransform: "uppercase" as const,
  color: "#9bb0ff",
  margin: 0,
};

export function MatchShareImage({ data }: { data: MatchShareCardData }) {
  const showScore = matchShareShowsScore(data.status);
  const sponsor = data.sponsor ?? null;
  return withSponsorFooter(
    <div style={{ ...frame, padding: sponsor ? "40px 56px 28px" : "64px" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p style={kicker}>{data.competition}</p>
        <p style={{ ...kicker, letterSpacing: 2, color: "#c5d2ff" }}>{matchShareStatusLabel(data.status)}</p>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 32 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <p style={{ fontSize: 40, margin: 0 }}>{data.homeTeam}</p>
        </div>
        <p style={{ fontSize: showScore ? 72 : 48, fontWeight: 400, margin: 0 }}>
          {showScore ? `${data.homeScore}-${data.awayScore}` : "vs"}
        </p>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, alignItems: "flex-end" }}>
          <p style={{ fontSize: 40, margin: 0 }}>{data.awayTeam}</p>
        </div>
      </div>
      <p style={{ fontSize: 28, margin: 0, color: "#c5d2ff" }}>
        {data.status === "SCHEDULED" ? formatMatchShareKickoff(data.startAt) : "Leonessa Cup"}
      </p>
    </div>,
    sponsor,
  );
}

export function FantaShareImage({ data }: { data: FantaShareCardData }) {
  return (
    <div style={frame}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={kicker}>Fanta Leonessa</p>
        <p style={{ fontSize: 52, margin: 0, fontWeight: 400 }}>{data.teamName}</p>
        <p style={{ fontSize: 32, margin: 0, color: "#9bb0ff" }}>{data.totalPoints} punti</p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
        {data.slots.slice(0, 15).map((slot, index) => (
          <div
            key={`${slot.role}-${index}`}
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "12px 16px",
              border: "1px solid rgba(155, 176, 255, 0.35)",
              borderRadius: 12,
              minWidth: 160,
            }}
          >
            <p style={{ margin: 0, fontSize: 22 }}>
              {slot.role}
              {slot.isCaptain ? " · C" : ""}
            </p>
            <p style={{ margin: 0, fontSize: 28, fontWeight: 400 }}>{slot.points} pt</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LevelShareImage({ data }: { data: LevelShareCardData }) {
  return (
    <div style={frame}>
      <p style={kicker}>Livello</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p style={{ fontSize: 48, margin: 0 }}>{data.displayName}</p>
        <p style={{ fontSize: 96, margin: 0, fontWeight: 400 }}>{data.level}</p>
        <p style={{ fontSize: 36, margin: 0, color: "#9bb0ff" }}>{data.levelName}</p>
      </div>
      <p style={{ fontSize: 28, margin: 0, color: "#c5d2ff" }}>Leonessa Cup</p>
    </div>
  );
}

function BrandMark() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {LOGO_SRC ? (
        // ImageResponse/satori: next/image is not available here.
        // eslint-disable-next-line @next/next/no-img-element
        <img alt="" height={56} src={LOGO_SRC} width={56} />
      ) : null}
      <p style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: 2 }}>Leonessa Cup</p>
    </div>
  );
}

function FigurinaSticker({
  initials,
  jerseyNumber,
  schoolShortName,
  schoolPrimaryColor,
  compact,
  displayLabel,
}: {
  initials: string;
  jerseyNumber: number | null;
  schoolShortName: string;
  schoolPrimaryColor: string | null;
  compact?: boolean;
  displayLabel?: string | null;
}) {
  const tint = schoolPrimaryColor && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(schoolPrimaryColor)
    ? schoolPrimaryColor
    : "#305cff";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: compact ? 360 : 420,
        height: compact ? 420 : 500,
        padding: compact ? 22 : 28,
        border: "16px solid #f4f7ff",
        borderRadius: 28,
        background: `linear-gradient(155deg, ${tint} 0%, #071034 78%)`,
        transform: "rotate(-6deg)",
        boxShadow: "0 28px 50px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <p
          style={{
            margin: 0,
            padding: "6px 12px",
            borderRadius: 999,
            background: tint,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: 2,
          }}
        >
          {schoolShortName}
        </p>
        <div style={{ display: "flex", width: 36, height: 36 }}>
          <svg height="36" viewBox="0 0 24 24" width="36">
            <path
              d="M12 2.5 14.6 8l6 .5-4.6 3.9 1.5 5.8L12 15.8 6.5 18.2 8 12.4 3.4 8.5l6-.5L12 2.5Z"
              fill="#f5e6a8"
            />
          </svg>
        </div>
      </div>
      <p
        style={{
          margin: 0,
          fontSize: displayLabel ? (compact ? 48 : 56) : compact ? 132 : 168,
          fontWeight: 800,
          letterSpacing: displayLabel ? 1 : 6,
          lineHeight: 0.85,
        }}
      >
        {displayLabel || initials}
      </p>
      <p
        style={{
          margin: 0,
          fontSize: compact ? 52 : 64,
          fontWeight: 800,
          letterSpacing: 2,
          opacity: 0.85,
        }}
      >
        {jerseyNumber != null ? `#${jerseyNumber}` : "LC"}
      </p>
    </div>
  );
}

function ShareHero({
  title,
  subtitle,
  sticker,
  sponsor,
}: {
  title: string;
  subtitle: string;
  sticker: ReactNode;
  sponsor?: ShareCardSponsor | null;
}) {
  const inner = (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: sponsor ? "28px 48px 16px" : "48px 56px",
        background: "linear-gradient(145deg, #131e52 0%, #071034 72%)",
        color: "#f4f7ff",
        fontFamily: "sans-serif",
      }}
    >
      {sticker}
      <div style={{ display: "flex", flexDirection: "column", gap: 18, width: 620, paddingLeft: 24 }}>
        <p style={DISPLAY}>{title}</p>
        <p style={{ margin: 0, fontSize: 28, color: "#9bb0ff" }}>{subtitle}</p>
        <BrandMark />
      </div>
    </div>
  );
  return withSponsorFooter(inner, sponsor);
}

export function WeekPlayerShareImage({ data }: { data: WeekPlayerShareCardData }) {
  const sponsor = data.sponsor ?? null;
  return (
    <ShareHero
      sponsor={sponsor}
      sticker={
        <FigurinaSticker
          compact={Boolean(sponsor)}
          displayLabel={data.displayLabel}
          initials={data.initials}
          jerseyNumber={data.jerseyNumber}
          schoolPrimaryColor={data.schoolPrimaryColor}
          schoolShortName={data.schoolShortName}
        />
      }
      subtitle={data.weekLabel}
      title="Giocatore della settimana"
    />
  );
}

export function TeamWeekShareImage({ data }: { data: TeamWeekShareCardData }) {
  const players = data.players.slice(0, 5);
  const spots = pitchPositions(players.map((player) => player.role));
  const resolvedNames = teamWeekShareResolvedNames(players);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "48px 56px",
        background: "linear-gradient(145deg, #131e52 0%, #071034 72%)",
        color: "#f4f7ff",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "relative",
          width: 460,
          height: 500,
          borderRadius: 28,
          background: "repeating-linear-gradient(90deg, #08162f 0 12.5%, #0c1d3e 12.5% 25%)",
          border: "8px solid #f4f7ff",
        }}
      >
        {players.map((player, index) => {
          const spot = spots[index] ?? { x: 50, y: 50 };
          return (
            <div
              key={`${player.initials}-${player.jerseyNumber}-${index}`}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                position: "absolute",
                left: `${spot.x}%`,
                top: `${spot.y}%`,
                width: 72,
                height: 72,
                marginLeft: -36,
                marginTop: -36,
                border: "4px solid #fff",
                borderRadius: 999,
                background: player.schoolPrimaryColor ?? "#305cff",
              }}
            >
              <p style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>{player.initials}</p>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 18, width: 580, paddingLeft: 24 }}>
        <p style={DISPLAY}>Squadra della settimana</p>
        <p style={{ margin: 0, fontSize: 28, color: "#9bb0ff" }}>{data.weekLabel}</p>
        {resolvedNames.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {resolvedNames.map((name) => (
              <p key={name} style={{ margin: 0, fontSize: 22, color: "#f4f7ff", fontWeight: 600 }}>
                {name}
              </p>
            ))}
          </div>
        ) : null}
        <BrandMark />
      </div>
    </div>
  );
}

export function MvpShareImage({ data }: { data: MvpShareCardData }) {
  const sponsor = data.sponsor ?? null;
  return (
    <ShareHero
      sponsor={sponsor}
      sticker={
        <FigurinaSticker
          compact={Boolean(sponsor)}
          displayLabel={data.displayLabel}
          initials={data.initials}
          jerseyNumber={data.jerseyNumber}
          schoolPrimaryColor={data.schoolPrimaryColor}
          schoolShortName={data.schoolShortName}
        />
      }
      subtitle={`${data.homeTeam} – ${data.awayTeam}`}
      title="MVP"
    />
  );
}

export function ShareCardImage({ data }: { data: ShareCardData }) {
  if (data.kind === "match") return <MatchShareImage data={data} />;
  if (data.kind === "fanta") return <FantaShareImage data={data} />;
  if (data.kind === "week-player") return <WeekPlayerShareImage data={data} />;
  if (data.kind === "team-week") return <TeamWeekShareImage data={data} />;
  if (data.kind === "mvp") return <MvpShareImage data={data} />;
  return <LevelShareImage data={data} />;
}
