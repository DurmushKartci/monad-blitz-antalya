// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {GunesPayi} from "../src/GunesPayi.sol";

interface TestVm {
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function expectRevert(bytes4) external;
    function expectPartialRevert(bytes4) external;
    function warp(uint256) external;
}

contract GunesPayiTest {
    TestVm private constant vm = TestVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address private constant ALICE = address(0xA11CE);
    address private constant BOB = address(0xB0B);
    address private constant BUYER = address(0xBEEF);
    GunesPayi private gp;
    uint256 private market;

    function setUp() public {
        gp = new GunesPayi();
        gp.setMeter(address(this), true);
        gp.setAutomation(address(this));
        market = gp.createMarket("Test", GunesPayi.MarketKind.site, 1e15, 20_000, 4e14, 3e15);
        vm.deal(BUYER, 10 ether);
    }

    function testDuplicateProductionAndAccess() public {
        uint256 panel = _panel(ALICE, true);
        vm.prank(BOB);
        vm.expectRevert(GunesPayi.Unauthorized.selector);
        gp.recordProduction(panel, 1, 1000);
        gp.recordProduction(panel, 1, 1000);
        vm.expectRevert(GunesPayi.DuplicateReading.selector);
        gp.recordProduction(panel, 1, 1000);
        _eq(gp.balanceOf(address(gp), market), 1000);
        vm.prank(BOB);
        vm.expectRevert(GunesPayi.Unauthorized.selector);
        gp.setSellRule(panel, false, 0, 0);
        vm.prank(BOB);
        vm.expectRevert(GunesPayi.Unauthorized.selector);
        gp.setMeter(BOB, true);
        vm.prank(ALICE);
        gp.setSellRule(panel, true, 7000, 4e15);
        gp.recordProduction(panel, 2, 1000); // Below minimum: everything stays in wallet.
        _eq(gp.balanceOf(ALICE, market), 1000);
        vm.prank(ALICE);
        gp.setSellRule(panel, true, 7000, 0);
        gp.recordProduction(panel, 3, 1000);
        _eq(gp.balanceOf(ALICE, market), 1300);
        _eq(gp.balanceOf(address(gp), market), 1700);
        vm.prank(ALICE);
        gp.safeTransferFrom(ALICE, BOB, market, 100, "");
        _eq(gp.balanceOf(BOB, market), 100);
        vm.prank(BOB);
        vm.expectRevert(GunesPayi.DirectPoolTransfer.selector);
        gp.safeTransferFrom(BOB, address(gp), market, 100, "");
    }

    function testPriceCurveBoundsAndBuyRefund() public {
        _eq(gp.price(market), 3e15);
        uint256 panel = _panel(ALICE, true);
        gp.recordProduction(panel, 1, 10_000);
        _eq(gp.price(market), 2e15);
        gp.recordProduction(panel, 2, 10_000);
        _eq(gp.price(market), 1e15);
        vm.prank(BUYER);
        vm.expectRevert(GunesPayi.PaymentTooSmall.selector);
        gp.buy{value: 1}(market, 1000, 3e15);
        vm.prank(BUYER);
        vm.expectRevert(GunesPayi.InsufficientPool.selector);
        gp.buy(market, 20_001, 3e15);
        uint256 before = BUYER.balance;
        vm.prank(BUYER);
        gp.buy{value: 1 ether}(market, 1000, 3e15);
        _eq(before - BUYER.balance, 1e15);
        _eq(gp.balanceOf(BUYER, market), 1000);
        require(gp.price(market) > 1e15, "Buy must raise price");
        gp.recordProduction(panel, 3, 100_000);
        _eq(gp.price(market), 4e14);
        _buy(119_000);
        _eq(gp.price(market), 3e15);
        vm.prank(BUYER);
        vm.expectRevert(GunesPayi.InvalidMarket.selector);
        gp.buy(0, 1, 3e15);
    }

    function testAutoBuyPriceBudgetModesAndDeposit() public {
        gp.recordProduction(_panel(ALICE, true), 1, 20_000);
        vm.startPrank(BUYER);
        uint256 conn = gp.registerConnection(market, GunesPayi.ConnectionKind.home);
        gp.deposit{value: 1 ether}();
        gp.setBuyRule(conn, GunesPayi.BuyMode.daily_target, 9e14, 1e17, 5000);
        vm.stopPrank();
        vm.expectRevert(GunesPayi.PriceLimit.selector);
        gp.autoBuy(BUYER, conn, 1000);
        _buyRule(conn, GunesPayi.BuyMode.daily_target, 3e15, 9e14, 5000);
        vm.expectRevert(GunesPayi.BudgetLimit.selector);
        gp.autoBuy(BUYER, conn, 1000);
        _buyRule(conn, GunesPayi.BuyMode.daily_target, 3e15, 1e15, 5000);
        vm.prank(ALICE);
        vm.expectRevert(GunesPayi.Unauthorized.selector);
        gp.autoBuy(BUYER, conn, 1000);
        vm.expectRevert(GunesPayi.Unauthorized.selector);
        gp.autoBuy(BOB, conn, 1000);
        gp.autoBuy(BUYER, conn, 1000);
        _eq(gp.deposits(BUYER), 1 ether - 1e15);
        _eq(gp.dailySpent(conn, block.timestamp / 1 days), 1e15);
        vm.expectRevert(GunesPayi.BudgetLimit.selector);
        gp.autoBuy(BUYER, conn, 1);
        _buyRule(conn, GunesPayi.BuyMode.daily_target, 3e15, 1 ether, 1000);
        vm.expectRevert(GunesPayi.ModeLimit.selector);
        gp.autoBuy(BUYER, conn, 1);
        vm.warp(block.timestamp + 1 days);
        gp.autoBuy(BUYER, conn, 1); // Daily counters reset without a loop.
        _buyRule(conn, GunesPayi.BuyMode.off, 0, 0, 0);
        vm.expectRevert(GunesPayi.InvalidRule.selector);
        gp.autoBuy(BUYER, conn, 1);
        _buyRule(conn, GunesPayi.BuyMode.consumption, 3e15, 1 ether, 0);
        vm.expectRevert(GunesPayi.ModeLimit.selector);
        gp.autoBuy(BUYER, conn, 1);
        gp.recordConsumption(conn, 1, 1501); // 1001 held, 500 missing.
        gp.autoBuy(BUYER, conn, 500);
        _eq(gp.outstandingShortfall(conn), 0);
        vm.startPrank(BUYER);
        gp.withdraw(gp.deposits(BUYER));
        gp.setBuyRule(conn, GunesPayi.BuyMode.daily_target, 3e15, 1 ether, 5000);
        vm.stopPrank();
        vm.expectRevert(GunesPayi.InsufficientDeposit.selector);
        gp.autoBuy(BUYER, conn, 1);
        _eq(gp.deposits(BUYER), 0);
    }

    function testBurnedEnergyCannotBeReused() public {
        gp.recordProduction(_panel(ALICE, false), 1, 1000);
        vm.prank(ALICE);
        uint256 conn = gp.registerConnection(market, GunesPayi.ConnectionKind.home);
        gp.recordConsumption(conn, 1, 1200);
        _eq(gp.balanceOf(ALICE, market), 0);
        _eq(gp.outstandingShortfall(conn), 200);
        _eq(gp.certificateCount(), 1);
        (address owner, uint256 mid, uint256 cid, uint256 wh) = gp.certificates(1);
        require(owner == ALICE && mid == market && cid == conn && wh == 1000, "Certificate mismatch");
        vm.expectRevert(GunesPayi.DuplicateReading.selector);
        gp.recordConsumption(conn, 1, 1200);
        vm.startPrank(ALICE);
        vm.expectPartialRevert(bytes4(keccak256("ERC1155InsufficientBalance(address,uint256,uint256,uint256)")));
        gp.retire(market, 1);
        vm.expectPartialRevert(bytes4(keccak256("ERC1155InsufficientBalance(address,uint256,uint256,uint256)")));
        gp.sellFromWallet(market, 1);
        vm.stopPrank();
        gp.recordProduction(_panel(ALICE, false), 2, 500);
        vm.startPrank(ALICE);
        gp.retire(market, 200);
        gp.sellFromWallet(market, 300);
        vm.stopPrank();
        _eq(gp.balanceOf(ALICE, market), 0);
        _eq(gp.balanceOf(address(gp), market), 300);
        (,,, wh) = gp.certificates(2);
        _eq(wh, 200);
    }

    function testTwoSellersProportionalIncomeAndLateDeposit() public {
        uint256 alicePanel = _panel(ALICE, true);
        gp.recordProduction(alicePanel, 1, 2000);
        gp.recordProduction(_panel(BOB, true), 1, 6000);
        uint256 cost = _buy(4000);
        _eq(gp.claimable(market, ALICE), cost / 4);
        _eq(gp.claimable(market, BOB), cost * 3 / 4);
        // Remaining Wh/share halves. New 1000 Wh earns 2000 original share units.
        gp.recordProduction(alicePanel, 2, 1000);
        (uint256 supply, uint256 total,) = gp.pools(market);
        (, uint256 shares,,) = gp.positions(market, ALICE);
        _eq(supply, 5000);
        _eq(total, 10_000 * 1e18);
        _eq(shares, 4000 * 1e18);
        _eq(gp.claimable(market, ALICE), cost / 4); // No retroactive income.
        uint256 aliceBefore = ALICE.balance;
        uint256 bobBefore = BOB.balance;
        vm.prank(ALICE);
        gp.claim(market);
        vm.prank(BOB);
        gp.claim(market);
        _eq(ALICE.balance - aliceBefore, cost / 4);
        _eq(BOB.balance - bobBefore, cost * 3 / 4);
        _eq(gp.claimable(market, ALICE), 0);
    }

    function testEmptyPoolEpochExcludesOldSharesAndPreservesClaims() public {
        uint256 alicePanel = _panel(ALICE, true);
        uint256 bobPanel = _panel(BOB, true);
        gp.recordProduction(alicePanel, 1, 1000);
        uint256 oldIncome = _buy(1000);
        gp.recordProduction(bobPanel, 1, 2000);
        uint256 bobIncome = _buy(1000);
        _eq(gp.claimable(market, ALICE), oldIncome);
        _eq(gp.claimable(market, BOB), bobIncome);
        bobIncome += _buy(1000);
        gp.recordProduction(bobPanel, 2, 1000); // Bob's old credit survives his re-entry.
        bobIncome += _buy(1000);
        gp.recordProduction(alicePanel, 2, 1000); // Alice lazily skips two empty epochs.
        _eq(gp.claimable(market, ALICE), oldIncome);
        uint256 aliceNewIncome = _buy(1000);
        _eq(gp.claimable(market, ALICE), oldIncome + aliceNewIncome);
        _eq(gp.claimable(market, BOB), bobIncome);
        uint256 before = ALICE.balance;
        vm.prank(ALICE);
        gp.claim(market);
        _eq(ALICE.balance - before, oldIncome + aliceNewIncome);
        before = BOB.balance;
        vm.prank(BOB);
        gp.claim(market);
        _eq(BOB.balance - before, bobIncome);
        vm.prank(ALICE);
        vm.expectRevert(GunesPayi.NothingToClaim.selector);
        gp.claim(market);
        _eq(address(gp).balance, 0);
    }

    function _panel(address user, bool automatic) private returns (uint256 id) {
        vm.startPrank(user);
        id = gp.registerPanel(market, 5000);
        gp.setSellRule(id, automatic, 10_000, 0);
        vm.stopPrank();
    }

    function _buy(uint256 wh) private returns (uint256 cost) {
        cost = gp.price(market) * wh / 1000;
        vm.prank(BUYER);
        gp.buy{value: cost}(market, wh, 3e15);
    }

    function _buyRule(uint256 conn, GunesPayi.BuyMode mode, uint256 maxPrice, uint256 budget, uint256 target) private {
        vm.prank(BUYER);
        gp.setBuyRule(conn, mode, maxPrice, budget, target);
    }

    function _eq(uint256 actual, uint256 expected) private pure { require(actual == expected, "Values differ"); }
}
