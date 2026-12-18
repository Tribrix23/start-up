import Image from "next/image";
import Link from "next/link";

export default function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Pollybase home">
      <Image
        className="brand-image"
        src="/pollybase-wordmark.png"
        alt="Pollybase"
        width={548}
        height={154}
        sizes="105px"
        priority
      />
      <span className="brand-wordmark-light" aria-hidden="true" />
    </Link>
  );
}

