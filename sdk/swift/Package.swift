// swift-tools-version: 5.7
import PackageDescription

let package = Package(
    name: "Pollybase",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [.library(name: "Pollybase", targets: ["Pollybase"])],
    targets: [.target(name: "Pollybase")]
)
