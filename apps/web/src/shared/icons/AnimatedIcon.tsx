import {
  useEffect,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
} from "react";
import type { AnimationItem } from "lottie-web";
import "./animated-icon.css";

const animationUrls = import.meta.glob<string>("./animations/*.json", {
  eager: true,
  import: "default",
  query: "?url&no-inline",
});

const animations = new Map<string, Promise<object>>();

function loadAnimationData(asset: string) {
  const cached = animations.get(asset);
  if (cached) return cached;

  const request = fetch(animationUrls[`./animations/${asset}.json`])
    .then((response) => {
      if (!response.ok) throw new Error(`Could not load icon: ${asset}`);
      return response.json() as Promise<object>;
    })
    .catch((error: unknown) => {
      animations.delete(asset);
      throw error;
    });

  animations.set(asset, request);
  return request;
}

export type IconProps = HTMLAttributes<HTMLSpanElement> & {
  size?: number | string;
};

type IconVariant = "mirror" | "up-left" | "up-right" | "loop";

export function createIcon(asset: string, variant?: IconVariant) {
  const loop = variant === "loop";

  function AnimatedIcon({
    size = 24,
    className = "",
    style,
    ...props
  }: IconProps) {
    const iconRef = useRef<HTMLSpanElement>(null);
    const surfaceRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
      const icon = iconRef.current;
      const surface = surfaceRef.current;
      if (!icon || !surface) return;
      const trigger =
        icon.closest("button, a[href], summary, [role='button']") ?? icon;
      const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
      let animation: AnimationItem | undefined;
      let active = true;
      let visible = false;
      let loading = false;

      const play = () => {
        if (visible && !motion.matches && animation?.isPaused) {
          animation.goToAndPlay(0, true);
        }
      };
      const updateMotion = () => {
        if (motion.matches || (loop && !visible))
          animation?.goToAndStop(0, true);
        else if (loop) play();
      };

      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        updateMotion();
        if (!visible || animation || loading) return;

        loading = true;
        void Promise.all([
          import("lottie-web/build/player/lottie_light.js"),
          loadAnimationData(asset),
        ])
          .then(([{ default: lottie }, data]) => {
            if (!active) return;

            animation = lottie.loadAnimation({
              container: surface,
              renderer: "svg",
              loop,
              autoplay: false,
              animationData: structuredClone(data),
              rendererSettings: { focusable: false, progressiveLoad: false },
            });
            if (!loop) animation.setSpeed(0.85);
            animation.addEventListener("DOMLoaded", () => {
              if (loop || trigger.matches(":hover, :focus-within")) play();
            });
            if (!loop) {
              animation.addEventListener("complete", () =>
                animation?.goToAndStop(0, true),
              );
              observer.disconnect();
            }
          })
          .catch(() => {
            // A later viewport entry can retry a failed request.
          })
          .finally(() => {
            loading = false;
          });
      });

      observer.observe(icon);
      trigger.addEventListener("pointerenter", play);
      trigger.addEventListener("focusin", play);
      motion.addEventListener("change", updateMotion);

      return () => {
        active = false;
        observer.disconnect();
        trigger.removeEventListener("pointerenter", play);
        trigger.removeEventListener("focusin", play);
        motion.removeEventListener("change", updateMotion);
        animation?.destroy();
      };
    }, []);

    const dimensions = {
      "--animated-icon-size": typeof size === "number" ? `${size}px` : size,
      ...style,
    } as CSSProperties;

    return (
      <span
        aria-hidden="true"
        {...props}
        ref={iconRef}
        className={`animated-icon ${className}`}
        style={dimensions}
        data-icon={asset}
        data-icon-variant={variant}
      >
        <span ref={surfaceRef} className="animated-icon__surface" />
      </span>
    );
  }

  return AnimatedIcon;
}
