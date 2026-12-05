// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {ERC1155Holder} from "@openzeppelin/contracts/token/ERC1155/utils/ERC1155Holder.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @notice Testnet energy accounting: one ERC-1155 unit is one Wh in one market.
contract GunesPayi is ERC1155, ERC1155Holder, ReentrancyGuard {
    enum MarketKind { site, apartman, fabrika, osb }
    enum ConnectionKind { home, shop, facility }
    enum BuyMode { off, consumption, daily_target }

    struct Market {
        string name;
        MarketKind kind;
        address manager;
        uint256 refPricePerKwh;
        uint256 refSupplyWh;
        uint256 floorPerKwh;
        uint256 capPerKwh;
    }
    struct Panel { address owner; uint256 marketId; uint256 capacityW; }
    struct Connection { address owner; uint256 marketId; ConnectionKind kind; }
    struct SellRule { bool automatic; uint256 sellBps; uint256 minPricePerKwh; }
    struct BuyRule {
        BuyMode mode;
        uint256 maxPricePerKwh;
        uint256 dailyBudgetWei;
        uint256 dailyTargetWh;
    }
    struct Pool { uint256 supplyWh; uint256 totalShares; uint256 epoch; }
    struct Position { uint256 epoch; uint256 shares; uint256 rewardDebt; uint256 credit; }
    struct Certificate { address owner; uint256 marketId; uint256 connId; uint256 wh; }

    uint256 private constant ACC = 1e27;
    uint256 private constant SHARE_SCALE = 1e18;
    address public immutable admin;
    address public automation;
    mapping(address => bool) public meters;
    uint256 public marketCount;
    uint256 public panelCount;
    uint256 public connectionCount;
    uint256 public certificateCount;
    mapping(uint256 => Market) public markets;
    mapping(uint256 => Panel) public panels;
    mapping(uint256 => Connection) public connections;
    mapping(uint256 => SellRule) public sellRules;
    mapping(uint256 => BuyRule) public buyRules;
    mapping(address => uint256) public deposits;
    mapping(uint256 => mapping(uint256 => bool)) public productionRecorded;
    mapping(uint256 => mapping(uint256 => bool)) public consumptionRecorded;
    mapping(uint256 => Pool) public pools;
    // Finalized epoch accumulators remain available for O(1) lazy claims.
    mapping(uint256 => mapping(uint256 => uint256)) public incomePerShare;
    mapping(uint256 => mapping(address => Position)) public positions;
    mapping(uint256 => Certificate) public certificates;
    mapping(uint256 => uint256) public outstandingShortfall;
    mapping(uint256 => mapping(uint256 => uint256)) public dailySpent;
    mapping(uint256 => mapping(uint256 => uint256)) public dailyBoughtWh;

    error Unauthorized();
    error InvalidMarket();
    error InvalidAmount();
    error InvalidRule();
    error DuplicateReading();
    error PriceLimit();
    error BudgetLimit();
    error ModeLimit();
    error InsufficientDeposit();
    error InsufficientPool();
    error PaymentTooSmall();
    error NothingToClaim();
    error TransferFailed();
    error DirectPoolTransfer();

    event MarketCreated(uint256 indexed marketId, address indexed manager, string name, MarketKind kind,
        uint256 refPricePerKwh, uint256 refSupplyWh, uint256 floorPerKwh, uint256 capPerKwh);
    event PanelRegistered(uint256 indexed panelId, uint256 indexed marketId, address indexed owner, uint256 capacityW);
    event ConnectionRegistered(uint256 indexed connId, uint256 indexed marketId, address indexed owner, ConnectionKind kind);
    event SellRuleSet(uint256 indexed panelId, bool automatic, uint256 sellBps, uint256 minPricePerKwh);
    event BuyRuleSet(uint256 indexed connId, BuyMode mode, uint256 maxPricePerKwh, uint256 dailyBudgetWei, uint256 dailyTargetWh);
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event Produced(uint256 indexed panelId, uint256 indexed marketId, address indexed owner, uint256 slot, uint256 wh, uint256 toPoolWh);
    event Consumed(uint256 indexed connId, uint256 indexed marketId, address indexed owner, uint256 slot, uint256 wh, uint256 burnedWh, uint256 shortfallWh);
    event Shortfall(uint256 indexed connId, uint256 indexed marketId, address indexed owner, uint256 slot, uint256 wh);
    event CertificateIssued(uint256 indexed no, address indexed owner, uint256 indexed marketId, uint256 connId, uint256 wh);
    event PoolDeposit(uint256 indexed marketId, address indexed user, uint256 wh, uint256 shares);
    event Bought(uint256 indexed marketId, address indexed buyer, uint256 indexed connId, uint256 wh, uint256 unitPrice, uint256 cost, bool isAuto);
    event PriceChanged(uint256 indexed marketId, uint256 supplyWh, uint256 pricePerKwh);
    event Claimed(uint256 indexed marketId, address indexed user, uint256 amount);
    event MeterSet(address indexed meter, bool enabled);
    event AutomationSet(address indexed automation);

    constructor() ERC1155("") { admin = msg.sender; }

    modifier onlyAdmin() { if (msg.sender != admin) revert Unauthorized(); _; }
    modifier onlyMeter() { if (!meters[msg.sender]) revert Unauthorized(); _; }

    function setMeter(address meter, bool enabled) external onlyAdmin {
        if (meter == address(0)) revert InvalidRule();
        meters[meter] = enabled;
        emit MeterSet(meter, enabled);
    }

    function setAutomation(address account) external onlyAdmin {
        if (account == address(0)) revert InvalidRule();
        automation = account;
        emit AutomationSet(account);
    }

    function createMarket(string calldata name, MarketKind kind, uint256 refPricePerKwh,
        uint256 refSupplyWh, uint256 floorPerKwh, uint256 capPerKwh) external returns (uint256 id)
    {
        if (bytes(name).length == 0 || refSupplyWh == 0 || refPricePerKwh == 0 ||
            floorPerKwh > refPricePerKwh || refPricePerKwh > capPerKwh) revert InvalidRule();
        id = ++marketCount;
        markets[id] = Market(name, kind, msg.sender, refPricePerKwh, refSupplyWh, floorPerKwh, capPerKwh);
        emit MarketCreated(id, msg.sender, name, kind, refPricePerKwh, refSupplyWh, floorPerKwh, capPerKwh);
        _priceChanged(id);
    }

    function registerPanel(uint256 marketId, uint256 capacityW) external returns (uint256 id) {
        _market(marketId);
        if (capacityW == 0) revert InvalidAmount();
        id = ++panelCount;
        panels[id] = Panel(msg.sender, marketId, capacityW);
        emit PanelRegistered(id, marketId, msg.sender, capacityW);
    }

    function registerConnection(uint256 marketId, ConnectionKind kind) external returns (uint256 id) {
        _market(marketId);
        id = ++connectionCount;
        connections[id] = Connection(msg.sender, marketId, kind);
        emit ConnectionRegistered(id, marketId, msg.sender, kind);
    }

    function setSellRule(uint256 panelId, bool automatic, uint256 sellBps, uint256 minPricePerKwh) external {
        if (panels[panelId].owner != msg.sender) revert Unauthorized();
        if (sellBps > 10_000) revert InvalidRule();
        sellRules[panelId] = SellRule(automatic, sellBps, minPricePerKwh);
        emit SellRuleSet(panelId, automatic, sellBps, minPricePerKwh);
    }

    function setBuyRule(uint256 connId, BuyMode mode, uint256 maxPricePerKwh,
        uint256 dailyBudgetWei, uint256 dailyTargetWh) external
    {
        if (connections[connId].owner != msg.sender) revert Unauthorized();
        if (mode != BuyMode.off && (maxPricePerKwh == 0 || dailyBudgetWei == 0 ||
            (mode == BuyMode.daily_target && dailyTargetWh == 0))) revert InvalidRule();
        buyRules[connId] = BuyRule(mode, maxPricePerKwh, dailyBudgetWei, dailyTargetWh);
        emit BuyRuleSet(connId, mode, maxPricePerKwh, dailyBudgetWei, dailyTargetWh);
    }

    function deposit() external payable nonReentrant {
        if (msg.value == 0) revert InvalidAmount();
        deposits[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0 || amount > deposits[msg.sender]) revert InsufficientDeposit();
        deposits[msg.sender] -= amount;
        _pay(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    function recordProduction(uint256 panelId, uint256 slot, uint256 wh) external onlyMeter nonReentrant {
        Panel memory panel = panels[panelId];
        if (panel.owner == address(0)) revert Unauthorized();
        if (wh == 0) revert InvalidAmount();
        if (productionRecorded[panelId][slot]) revert DuplicateReading();
        productionRecorded[panelId][slot] = true;
        SellRule memory rule = sellRules[panelId];
        uint256 toPool = rule.automatic && price(panel.marketId) >= rule.minPricePerKwh
            ? Math.mulDiv(wh, rule.sellBps, 10_000) : 0;
        if (toPool != 0) {
            _poolDeposit(panel.marketId, panel.owner, toPool);
            _mint(address(this), panel.marketId, toPool, "");
        }
        if (wh > toPool) _mint(panel.owner, panel.marketId, wh - toPool, "");
        emit Produced(panelId, panel.marketId, panel.owner, slot, wh, toPool);
        _priceChanged(panel.marketId);
    }

    function recordConsumption(uint256 connId, uint256 slot, uint256 wh) external onlyMeter nonReentrant {
        Connection memory conn = connections[connId];
        if (conn.owner == address(0)) revert Unauthorized();
        if (wh == 0) revert InvalidAmount();
        if (consumptionRecorded[connId][slot]) revert DuplicateReading();
        consumptionRecorded[connId][slot] = true;
        uint256 burned = Math.min(balanceOf(conn.owner, conn.marketId), wh);
        if (burned != 0) {
            _burn(conn.owner, conn.marketId, burned);
            _certificate(conn.owner, conn.marketId, connId, burned);
        }
        uint256 missing = wh - burned;
        if (missing != 0) {
            outstandingShortfall[connId] += missing;
            emit Shortfall(connId, conn.marketId, conn.owner, slot, missing);
        }
        emit Consumed(connId, conn.marketId, conn.owner, slot, wh, burned, missing);
    }

    function price(uint256 marketId) public view returns (uint256) {
        Market storage market = _market(marketId);
        uint256 supply = pools[marketId].supplyWh;
        if (supply == 0) return market.capPerKwh;
        return Math.min(market.capPerKwh, Math.max(market.floorPerKwh,
            Math.mulDiv(market.refPricePerKwh, market.refSupplyWh, supply)));
    }

    function buy(uint256 marketId, uint256 wh, uint256 maxPricePerKwh) external payable nonReentrant {
        (uint256 unitPrice, uint256 cost) = _quote(marketId, wh, maxPricePerKwh);
        if (msg.value < cost) revert PaymentTooSmall();
        _buy(marketId, msg.sender, 0, wh, unitPrice, cost, false);
        if (msg.value > cost) _pay(msg.sender, msg.value - cost);
    }

    function autoBuy(address user, uint256 connId, uint256 wh) external nonReentrant {
        if (msg.sender != automation) revert Unauthorized();
        Connection memory conn = connections[connId];
        if (conn.owner != user || user == address(0)) revert Unauthorized();
        BuyRule memory rule = buyRules[connId];
        if (rule.mode == BuyMode.off) revert InvalidRule();
        (uint256 unitPrice, uint256 cost) = _quote(conn.marketId, wh, rule.maxPricePerKwh);
        uint256 day = block.timestamp / 1 days;
        if (dailySpent[connId][day] + cost > rule.dailyBudgetWei) revert BudgetLimit();
        if (rule.mode == BuyMode.consumption) {
            if (wh > outstandingShortfall[connId]) revert ModeLimit();
            outstandingShortfall[connId] -= wh;
        } else if (dailyBoughtWh[connId][day] + wh > rule.dailyTargetWh) revert ModeLimit();
        if (cost > deposits[user]) revert InsufficientDeposit();
        deposits[user] -= cost;
        dailySpent[connId][day] += cost;
        dailyBoughtWh[connId][day] += wh;
        _buy(conn.marketId, user, connId, wh, unitPrice, cost, true);
    }

    function sellFromWallet(uint256 marketId, uint256 wh) external nonReentrant {
        _market(marketId);
        if (wh == 0) revert InvalidAmount();
        _poolDeposit(marketId, msg.sender, wh);
        _safeTransferFrom(msg.sender, address(this), marketId, wh, "");
        _priceChanged(marketId);
    }

    function claim(uint256 marketId) external nonReentrant {
        _market(marketId);
        _settle(marketId, msg.sender);
        Position storage pos = positions[marketId][msg.sender];
        uint256 amount = pos.credit;
        if (amount == 0) revert NothingToClaim();
        pos.credit = 0;
        _pay(msg.sender, amount);
        emit Claimed(marketId, msg.sender, amount);
    }

    function claimable(uint256 marketId, address user) external view returns (uint256) {
        _market(marketId);
        Position storage pos = positions[marketId][user];
        return pos.credit + Math.mulDiv(pos.shares, incomePerShare[marketId][pos.epoch], ACC) - pos.rewardDebt;
    }

    function retire(uint256 marketId, uint256 wh) external nonReentrant {
        _market(marketId);
        if (wh == 0) revert InvalidAmount();
        _burn(msg.sender, marketId, wh);
        _certificate(msg.sender, marketId, 0, wh);
    }

    // Direct user transfers to the pool would bypass share accounting; use sellFromWallet.
    function safeTransferFrom(address from, address to, uint256 id, uint256 value, bytes memory data) public override {
        if (to == address(this)) revert DirectPoolTransfer();
        super.safeTransferFrom(from, to, id, value, data);
    }

    function safeBatchTransferFrom(address from, address to, uint256[] memory ids, uint256[] memory values,
        bytes memory data) public override
    {
        if (to == address(this)) revert DirectPoolTransfer();
        super.safeBatchTransferFrom(from, to, ids, values, data);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC1155, ERC1155Holder) returns (bool) {
        return super.supportsInterface(interfaceId);
    }

    function _market(uint256 id) private view returns (Market storage market) {
        if (id == 0 || id > marketCount) revert InvalidMarket();
        return markets[id];
    }

    function _quote(uint256 marketId, uint256 wh, uint256 maxPricePerKwh) private view returns (uint256 unitPrice, uint256 cost) {
        unitPrice = price(marketId);
        if (wh == 0) revert InvalidAmount();
        if (unitPrice > maxPricePerKwh) revert PriceLimit();
        if (wh > pools[marketId].supplyWh) revert InsufficientPool();
        cost = Math.mulDiv(unitPrice, wh, 1000);
        if (cost == 0) revert InvalidAmount();
    }

    function _poolDeposit(uint256 marketId, address user, uint256 wh) private {
        Pool storage pool = pools[marketId];
        _settle(marketId, user);
        uint256 shares = pool.supplyWh == 0 ? wh * SHARE_SCALE : Math.mulDiv(wh, pool.totalShares, pool.supplyWh);
        if (shares == 0) revert InvalidAmount();
        Position storage pos = positions[marketId][user];
        pos.shares += shares;
        pool.totalShares += shares;
        pool.supplyWh += wh;
        pos.rewardDebt = Math.mulDiv(pos.shares, incomePerShare[marketId][pool.epoch], ACC);
        emit PoolDeposit(marketId, user, wh, shares);
    }

    function _settle(uint256 marketId, address user) private {
        Pool storage pool = pools[marketId];
        Position storage pos = positions[marketId][user];
        uint256 acc = incomePerShare[marketId][pos.epoch];
        pos.credit += Math.mulDiv(pos.shares, acc, ACC) - pos.rewardDebt;
        if (pos.epoch != pool.epoch) {
            pos.epoch = pool.epoch;
            pos.shares = 0;
            pos.rewardDebt = 0;
        } else pos.rewardDebt = Math.mulDiv(pos.shares, acc, ACC);
    }

    function _buy(uint256 marketId, address buyer, uint256 connId, uint256 wh, uint256 unitPrice, uint256 cost, bool isAuto) private {
        Pool storage pool = pools[marketId];
        incomePerShare[marketId][pool.epoch] += Math.mulDiv(cost, ACC, pool.totalShares);
        pool.supplyWh -= wh;
        if (pool.supplyWh == 0) {
            pool.totalShares = 0;
            ++pool.epoch;
        }
        _safeTransferFrom(address(this), buyer, marketId, wh, "");
        emit Bought(marketId, buyer, connId, wh, unitPrice, cost, isAuto);
        _priceChanged(marketId);
    }

    function _certificate(address owner, uint256 marketId, uint256 connId, uint256 wh) private {
        uint256 no = ++certificateCount;
        certificates[no] = Certificate(owner, marketId, connId, wh);
        emit CertificateIssued(no, owner, marketId, connId, wh);
    }

    function _priceChanged(uint256 marketId) private {
        emit PriceChanged(marketId, pools[marketId].supplyWh, price(marketId));
    }

    function _pay(address user, uint256 amount) private {
        (bool ok,) = payable(user).call{value: amount}("");
        if (!ok) revert TransferFailed();
    }
}
