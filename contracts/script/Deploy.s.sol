// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {GunesPayi} from "../src/GunesPayi.sol";

interface DeployVm {
    function envUint(string calldata) external returns (uint256);
    function envAddress(string calldata) external returns (address);
    function envOr(string calldata, address) external returns (address);
    function addr(uint256) external returns (address);
    function startBroadcast(uint256) external;
    function stopBroadcast() external;
}

contract Deploy {
    DeployVm private constant vm = DeployVm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external returns (GunesPayi deployed) {
        uint256 key = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(key);
        require(deployer == vm.envAddress("DEPLOYER_ADDRESS"), "Deployer address mismatch");
        address meter = vm.envOr("METER_ADDRESS", deployer);
        address automation = vm.envOr("AUTOMATION_ADDRESS", deployer);
        vm.startBroadcast(key);
        deployed = new GunesPayi();
        deployed.createMarket(unicode"Güneşli Konut Sitesi", GunesPayi.MarketKind.site, 1e15, 20_000, 4e14, 3e15);
        deployed.createMarket("Antalya OSB", GunesPayi.MarketKind.osb, 1e15, 20_000, 4e14, 3e15);
        deployed.setMeter(meter, true);
        deployed.setAutomation(automation);
        vm.stopBroadcast();
    }
}
