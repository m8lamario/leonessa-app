import {
  formatMatchShareKickoff,
  matchShareShowsScore,
  matchShareStatusLabel,
  type FantaShareCardData,
  type LevelShareCardData,
  type MatchShareCardData,
  type ShareCardData,
} from "../lib/share-card-domain";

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

const kicker = {
  fontSize: 28,
  letterSpacing: 4,
  textTransform: "uppercase" as const,
  color: "#9bb0ff",
  margin: 0,
};

export function MatchShareImage({ data }: { data: MatchShareCardData }) {
  const showScore = matchShareShowsScore(data.status);
  return (
    <div style={frame}>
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
    </div>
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

export function ShareCardImage({ data }: { data: ShareCardData }) {
  if (data.kind === "match") return <MatchShareImage data={data} />;
  if (data.kind === "fanta") return <FantaShareImage data={data} />;
  return <LevelShareImage data={data} />;
}
