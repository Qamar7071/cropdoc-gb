/* Weather forecast for the farmer's district or village: 7 days, alerts, source and update time. */
import { useQuery } from "@tanstack/react-query";
import { CloudOff, CloudRain, Droplet, LocateFixed, MapPin, Search, Thermometer, Wind } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PageShell } from "../components/PageShell";
import { Button, Card, Skeleton } from "../components/ui";
import { useI18n } from "../i18n";
import { api, type Bilingual } from "../lib/api";
import { DISTRICTS, useDistrict } from "../state/district";

type Place = { district: string } | { lat: number; lon: number };

export function WeatherPage() {
  const { t, lang, district: districtName } = useI18n();
  const { district } = useDistrict();
  const [place, setPlace] = useState<Place>({ district: district || "Gilgit" });
  const [village, setVillage] = useState("");
  const [locating, setLocating] = useState(false);
  const weather = useQuery({
    queryKey: ["weather", "week", place],
    queryFn: () => api.weather({ ...place, days: 7 }),
    staleTime: 15 * 60_000,
    retry: false,
  });
  const w = weather.data;
  const pick = (text?: Bilingual) => (text ? (lang === "ur" ? text.ur : text.en) : "");
  const locale = lang === "ur" ? "ur-PK" : "en-GB";

  function searchVillage(event: FormEvent) {
    event.preventDefault();
    if (village.trim()) setPlace({ district: village.trim() });
  }
  function useMyLocation() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPlace({ lat: Math.round(pos.coords.latitude * 10) / 10, lon: Math.round(pos.coords.longitude * 10) / 10 });
        setLocating(false);
      },
      () => setLocating(false),
      { timeout: 10_000, maximumAge: 30 * 60_000 },
    );
  }

  return (
    <PageShell title={t("weather.pageTitle")} lead={t("weather.pageLead")}>
      <Card className="!p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
          <label className="block text-sm font-semibold text-gray-800">
            {t("farm.district")}
            <select
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 font-normal"
              value={"district" in place && (DISTRICTS as readonly string[]).includes(place.district) ? place.district : ""}
              onChange={(e) => e.target.value && setPlace({ district: e.target.value })}
              data-testid="weather-district"
            >
              <option value="">{t("farm.choose")}</option>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {districtName(d)}
                </option>
              ))}
            </select>
          </label>
          <form onSubmit={searchVillage} className="block text-sm font-semibold text-gray-800">
            {t("weather.village")}
            <div className="mt-1 flex gap-2">
              <input className="w-full rounded-lg border border-gray-300 px-3 py-2.5 font-normal" value={village} maxLength={60} onChange={(e) => setVillage(e.target.value)} placeholder={t("weather.villageHint")} />
              <Button type="submit" variant="secondary" aria-label={t("weather.search")}>
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </form>
          <Button variant="secondary" onClick={useMyLocation} disabled={locating}>
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {locating ? t("weather.locating") : t("weather.myLocation")}
          </Button>
        </div>
      </Card>

      {weather.isPending && <Skeleton className="h-96 w-full" />}
      {(weather.isError || (w && !w.available)) && (
        <Card className="flex items-start gap-3 !p-5" data-testid="weather-unavailable">
          <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-gray-600" aria-hidden="true" />
          <p className="text-gray-800">
            {w?.reason === "disabled" ? t("weather.disabled") : w?.reason === "place_not_found" ? t("weather.notFound") : t("weather.unavailable")}
          </p>
        </Card>
      )}
      {w?.available && w.current && (
        <>
          <Card className="!p-5" data-testid="weather-now">
            <p className="flex items-center gap-1 text-sm text-gray-600">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {w.place ? districtName(w.place) : t("weather.nearYou")}
            </p>
            <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-2">
              <p className="text-5xl font-bold text-gray-900">
                <span dir="ltr" className="latin">{w.current.temperature != null ? Math.round(w.current.temperature) : "–"}°C</span>
              </p>
              <p className="text-xl font-semibold text-gray-800">{pick(w.current.summary)}</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-5 text-sm text-gray-700">
              <span className="flex items-center gap-1">
                <Droplet className="h-4 w-4" aria-hidden="true" />
                {t("weather.humidity")}: <span dir="ltr" className="latin">{w.current.humidity ?? "–"}%</span>
              </span>
              <span className="flex items-center gap-1">
                <Wind className="h-4 w-4" aria-hidden="true" />
                {t("weather.wind")}: <span dir="ltr" className="latin">{w.current.wind_kmh ?? "–"} km/h</span>
              </span>
            </div>
          </Card>
          {(w.advisories ?? []).length > 0 && (
            <Card className="!p-5" data-testid="weather-alerts">
              <h2 className="mb-2 text-lg font-bold text-gray-900">{t("weather.alerts")}</h2>
              <ul className="space-y-1.5 text-amber-950">
                {(w.advisories ?? []).map((note) => (
                  <li key={note.en} className="rounded-lg bg-amber-50 px-3 py-2">
                    {pick(note)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-gray-500">{pick(w.advisory_note)}</p>
            </Card>
          )}
          <Card className="!p-5">
            <h2 className="mb-3 text-lg font-bold text-gray-900">{t("weather.week")}</h2>
            <ul className="divide-y divide-gray-100" data-testid="weather-week">
              {(w.daily ?? []).map((day) => (
                <li key={day.date} className="grid grid-cols-[6.5rem_1fr] gap-2 py-3 sm:grid-cols-[8rem_1fr_auto_auto_auto] sm:items-center sm:gap-4">
                  <p className="font-semibold text-gray-900">{new Date(`${day.date}T12:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" })}</p>
                  <p className="text-gray-800">{pick(day.summary)}</p>
                  <p className="flex items-center gap-1 text-sm text-gray-700">
                    <Thermometer className="h-4 w-4" aria-hidden="true" />
                    <span dir="ltr" className="latin">{day.temp_min != null ? Math.round(day.temp_min) : "–"}° – {day.temp_max != null ? Math.round(day.temp_max) : "–"}°</span>
                  </p>
                  <p className="flex items-center gap-1 text-sm text-gray-700">
                    <CloudRain className="h-4 w-4" aria-hidden="true" />
                    <span dir="ltr" className="latin">{day.precipitation_probability ?? "–"}% · {day.precipitation_mm ?? "–"} mm</span>
                  </p>
                  <p className="flex items-center gap-1 text-sm text-gray-700">
                    <Wind className="h-4 w-4" aria-hidden="true" />
                    <span dir="ltr" className="latin">{day.wind_gusts_kmh != null ? `${Math.round(day.wind_gusts_kmh)} km/h` : "–"}</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-gray-500" data-testid="weather-source">
              {w.attribution}
              {w.fetched_at ? ` · ${t("weather.updated")} ${new Date(w.fetched_at * 1000).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}` : ""}
            </p>
          </Card>
        </>
      )}
    </PageShell>
  );
}
