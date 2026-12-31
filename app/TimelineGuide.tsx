import React from "react";

const android = [
  {
    title: "Settings",
    rows: [
      "Display",
      "Battery",
      "",
      "Security and privacy",
      "Location",
      "Safety and emergency",
      "",
      "Accounts and backup",
    ],
    tap: 4,
    caption: (
      <>
        Open <strong>Settings</strong>, scroll down and tap{" "}
        <strong>Location</strong>.
      </>
    ),
  },
  {
    title: "Location",
    rows: ["On", "", "App permissions", "Location services", "", "Maps"],
    tap: 3,
    caption: (
      <>
        Tap <strong>Location services</strong>.
      </>
    ),
  },
  {
    title: "Location services",
    rows: [
      "Wi-Fi scanning",
      "Bluetooth scanning",
      "",
      "Earthquake alerts",
      "Location Accuracy",
      "Location Sharing",
      "Timeline",
    ],
    tap: 6,
    caption: (
      <>
        Tap <strong>Timeline</strong>.
      </>
    ),
  },
  {
    title: "Timeline",
    rows: ["", "", "", "Export Timeline data"],
    tap: 3,
    caption: (
      <>
        Tap <strong>Export Timeline data</strong>. Unlock your phone if
        prompted.
      </>
    ),
  },
  {
    title: "Downloads",
    rows: [],
    tap: -1,
    caption: (
      <>
        Tap <strong>Save</strong>. Look for <strong>Timeline.json</strong> in
        Downloads or the folder you chose.
      </>
    ),
  },
];
const apple = [
  {
    title: "Google Maps",
    rows: [],
    tap: -1,
    caption: (
      <>
        Open <strong>Google Maps</strong> and tap your{" "}
        <strong>profile picture</strong>.
      </>
    ),
  },
  {
    title: "Google Maps",
    rows: [
      "Your profile",
      "Your Timeline",
      "Location sharing",
      "Offline maps",
      "",
      "Settings",
      "Help & feedback",
    ],
    tap: 5,
    caption: (
      <>
        Tap <strong>Settings</strong>.
      </>
    ),
  },
  {
    title: "Settings",
    rows: [
      "Navigation",
      "Notifications",
      "Distance units",
      "",
      "Personal content",
      "Maps history",
    ],
    tap: 4,
    caption: (
      <>
        Choose <strong>Personal content</strong>.
      </>
    ),
  },
  {
    title: "Personal content",
    rows: ["", "", "", "Export Timeline data"],
    tap: 3,
    caption: (
      <>
        Tap <strong>Export Timeline data</strong>.
      </>
    ),
  },
  {
    title: "Save to Files",
    rows: [],
    tap: -1,
    caption: (
      <>
        Choose <strong>Save to Files</strong>, pick a folder and tap{" "}
        <strong>Save</strong>.
      </>
    ),
  },
];
const hints = [
  "Brightness, Eye comfort shield",
  "Power saving, Charging",
  "",
  "Biometrics, App security",
  "Location requests",
  "Medical info, Emergency alerts",
  "",
  "Manage accounts",
];
const icons = [
  "M-5 0H5M0-5V5M-4-4L4 4M4-4L-4 4",
  "M-3-4H3V5H-3ZM-1-6H1",
  "",
  "M0-5L4-3V0Q4 3 0 5Q-4 3-4 0V-3Z",
  "M0 6Q-8-4 0-5Q8-4 0 6M0-2V0",
  "M0-5L5 4H-5ZM0-1V1",
  "",
  "M-4 3Q-7 0-4-1Q-3-6 1-3Q6-3 5 3Z",
];
function Phone({ step, index, ios }) {
  const map = ios && index === 0;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 214 444"
      fill="#181c22"
      fontFamily="Arial,sans-serif"
      fontSize="11.5"
    >
      <rect
        x="2"
        y="2"
        width="210"
        height="440"
        rx="28"
        fill="#0a0e10"
        stroke="#53635e"
      />
      <rect
        x="7"
        y="7"
        width="200"
        height="430"
        rx="23"
        fill={index >= 3 ? "white" : "#f1f2f6"}
      />
      <text x="22" y="24" fontSize="10">
        9:41
      </text>
      <rect
        x={ios ? 80 : 102}
        y="13"
        width={ios ? 54 : 10}
        height="10"
        rx="5"
        fill="black"
      />
      <path
        d="M162 24v-3m3 3v-5m3 5v-7m3 7v-9"
        stroke="#141619"
        strokeWidth="2"
      />
      <rect
        x="177"
        y="16"
        width="14"
        height="7"
        rx="2"
        stroke="#141619"
        fill="none"
      />
      <path d="M179 19.5h9m4 0h1" stroke="#141619" strokeWidth="3" />
      {index > 0 && <path d="M25 41l-5 5 5 5" fill="none" stroke="#111" />}
      <text
        x={index ? 35 : 20}
        y={index ? 50 : 65}
        fontWeight="600"
        fontSize={index ? 14 : 18}
      >
        {step.title}
      </text>
      {map && (
        <>
          <path fill="#dfebdb" d="M7 82h200v328H7z" />
          <path
            stroke="white"
            strokeWidth="10"
            fill="none"
            d="M7 136L207 240M53 82L130 410M7 343L207 149M7 266L207 360"
          />
          <path
            d="M170 82Q70 205 174 410"
            stroke="#acd7ff"
            strokeWidth="22"
            fill="none"
          />
          <circle
            cx="109"
            cy="231"
            r="8"
            fill="#2476ee"
            stroke="white"
            strokeWidth="3"
          />
          <circle
            cx="179"
            cy="57"
            r="17"
            className="guide-tap"
            fill="#fff2ae"
            stroke="#ffaa00"
            strokeWidth="2"
          />
          <circle cx="179" cy="53" r="5" fill="#3972cf" />
          <path d="M170 66q9-16 18 0" fill="#3972cf" />
        </>
      )}
      {index === 3 && (
        <>
          <circle cx="32" cy="84" r="14" fill="#dce7ff" />
          <circle cx="32" cy="81" r="3" fill="#3972cf" />
          <path d="M26 90q6-12 12 0" fill="#3972cf" />
          {[52, 52, 18, 18, 18, 18, 18, 18].map((x, i) => (
            <rect
              key={i}
              x={x}
              y={[74, 86, 116, 128, 151, 163, 240, 274][i]}
              width={[66, 95, 94, 127, 72, 109, 104, 82][i]}
              height="6"
              rx="3"
              fill="#e1e4ea"
            />
          ))}
        </>
      )}
      {step.rows.map((name, i) => {
        const active = i === step.tap,
          icon = index === 0 || name === "Maps" || index === 3;
        const y = index === 3 ? 178 : (index ? 63 : 80) + i * 37;
        const toggle = !ios && (name === "On" || name.endsWith("scanning"));
        return (
          name && (
            <g key={i} transform={`translate(13 ${y})`}>
              <rect
                width="188"
                height="35"
                rx="11"
                fill={active ? "#fff3b4" : "white"}
                stroke={active ? "#ffab00" : "none"}
                strokeWidth="2"
              />
              {icon && (
                <g transform="translate(21 17.5)">
                  <circle
                    r="10.5"
                    fill={
                      index === 0
                        ? [
                            "#32ac60",
                            "#2aa498",
                            "",
                            "#426fea",
                            "#25a76c",
                            "#ed5b39",
                            "",
                            "#457bef",
                          ][i]
                        : "#1674ef"
                    }
                  />
                  <path
                    d={
                      icons[i] && index === 0
                        ? icons[i]
                        : index === 3
                          ? "M0-5V2M-3-1L0 2 3-1M-4 5H4"
                          : icons[4]
                    }
                    stroke="white"
                    fill="none"
                    strokeWidth="1.5"
                  />
                </g>
              )}
              <text x={icon ? 40 : 11} y={index ? 22 : 16}>
                {name}
              </text>
              {!index && (
                <text x="40" y="29" fontSize="8.5" fill="#596070">
                  {hints[i]}
                </text>
              )}
              {toggle && (
                <>
                  <rect
                    x="151"
                    y="10"
                    width="27"
                    height="15"
                    rx="8"
                    fill="#2378ff"
                  />
                  <circle cx="171" cy="17.5" r="6" fill="white" />
                </>
              )}
              {active && (
                <circle
                  cx="172"
                  cy="17.5"
                  r="10"
                  className="guide-tap"
                  fill="#bbb681"
                  stroke="#e7dc92"
                  strokeWidth="4"
                />
              )}
            </g>
          )
        );
      })}
      {index === 4 && (
        <>
          {Array.from({ length: 6 }, (_, i) => (
            <g
              key={i}
              transform={`translate(${17 + (i % 2) * 94} ${65 + Math.floor(i / 2) * 78})`}
            >
              <rect width="86" height="71" rx="9" fill="#f0f2f5" />
              <path d="M39 23h6l4 4v9H39Z" fill="#c2cad3" />
              <rect x="21" y="44" width="44" height="5" rx="2" fill="#d9dee5" />
            </g>
          ))}
          <path d="M7 371H207" stroke="#ddd" />
          <text x="16" y="396">
            Timeline.json
          </text>
          <path d="M16 404H137" stroke="#2677ff" />
          <rect
            className="guide-tap"
            x="141"
            y="375"
            width="56"
            height="35"
            rx="18"
            fill="white"
            stroke="#ffab00"
            strokeWidth="3"
          />
          <rect x="146" y="380" width="46" height="25" rx="13" fill="#1476ee" />
          <text x="169" y="396" textAnchor="middle" fill="white">
            Save
          </text>
        </>
      )}
      {ios ? (
        <rect x="72" y="426" width="70" height="4" rx="2" />
      ) : (
        <path
          stroke="#848995"
          fill="none"
          d="M54 420v9m4-9v9m45-9h8v8h-8ZM158 419l-5 5 5 5"
        />
      )}
    </svg>
  );
}
export const TimelineGuide = React.memo(function TimelineGuide({
  ios,
}: {
  ios: boolean;
}) {
  const ref = React.useRef<HTMLOListElement>(null);
  const [current, stepTo] = React.useState(0);
  const steps = ios ? apple : android;
  React.useEffect(() => stepTo(0), [ios]);
  return (
    <>
      <ol
        key={String(ios)}
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          const stride =
            (el.children[1] as HTMLElement).offsetLeft -
            (el.children[0] as HTMLElement).offsetLeft;
          if (stride)
            stepTo(
              el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
                ? steps.length - 1
                : Math.round(el.scrollLeft / stride),
            );
        }}
        className="phone-guide"
        aria-label="Timeline export steps"
        tabIndex={0}
      >
        {(ios ? apple : android).map((step, index) => (
          <li key={index}>
            <b className="step-index">Step {index + 1}</b>
            <Phone step={step} index={index} ios={ios} />
            {step.caption}
          </li>
        ))}
      </ol>
      <div className="step-nav">
        Swipe for steps
        {steps.map((_, i) => (
          <button
            key={i}
            aria-label={"Step " + (i + 1)}
            aria-current={current === i ? "step" : undefined}
            onClick={() => {
              const el = ref.current;
              el.scrollTo({
                left:
                  (el.children[i] as HTMLElement).offsetLeft -
                  (el.children[0] as HTMLElement).offsetLeft,
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              });
            }}
          />
        ))}
      </div>
    </>
  );
});
