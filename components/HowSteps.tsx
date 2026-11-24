"use client";

import { CheckCircle2 } from "lucide-react";
import type { CSSProperties } from "react";
import { useScrollReveal } from "./useScrollReveal";

const steps = [
  ["01", 0, "Создайте профиль", "Расскажите о своих навыках и интересах"],
  ["02", 38, "Найдите наставника", "Или станьте им сами"],
  ["03", 65, "Обменивайтесь знаниями", "Проводите занятия в удобном формате"],
  ["04", 100, "Получайте SWITCH Hours", "За преподавание и развивайтесь дальше"],
] as const;

export function HowSteps() {
  const { grid, motion } = useScrollReveal();

  return (
    <div ref={grid} className="how-grid" data-motion={motion}>
      {steps.map(([number, position, title, text], index) => (
        <article key={number} style={{
          "--step-position": `${position}%`,
          "--step-start": index === 0 ? "12%" : "0%",
          "--step-delay": `${index * 300}ms`,
        } as CSSProperties}>
          <span>{number}</span>
          <div className="how-track" aria-hidden="true">
            <CheckCircle2 className="how-marker" size={22}/>
          </div>
          <h3>{title}</h3>
          <p>{text}</p>
        </article>
      ))}
    </div>
  );
}
